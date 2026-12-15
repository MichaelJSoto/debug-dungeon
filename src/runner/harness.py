# Programmer: Michael Soto
# Date: 2026-12-15
# Version: 1.1
# Intent: Runs a player's Python answer against one typed challenge and reports the tests, behavior checks, output and any error as JSON.
# Decision: Everything crosses the JS boundary as JSON text, and the player's code is compiled as "<your code>" so error lines come only from the player's own frames (or the def line when calling the entry fails), never from this file. Values are shown with repr, but printed text is shown as the lines the player would see, unless it holds something the eye would miss.

import ast
import json
import sys
from contextlib import redirect_stdout

PLAYER_FILE = "<your code>"
OUTPUT_CAP = 10_000
REPR_CAP = 300
PRINTED_LINE_CAP = 10


class TooMuchOutput(BaseException):
    """Raised by the output sink past the cap; a BaseException so `except Exception` in player code cannot swallow it."""


class CappedOutput:
    """A stdout stand-in that keeps the first OUTPUT_CAP characters and stops the run past that."""

    # Starts empty and under the cap.
    def __init__(self):
        self.parts = []
        self.size = 0
        self.over = False

    # Keeps text up to the cap, then marks the round as over the cap and raises to stop it.
    def write(self, text):
        text = str(text)
        room = OUTPUT_CAP - self.size
        if len(text) > room:
            self.parts.append(text[:room])
            self.size = OUTPUT_CAP
            self.over = True
            raise TooMuchOutput()
        self.parts.append(text)
        self.size += len(text)
        return len(text)

    # Nothing is buffered, so flushing does nothing.
    def flush(self):
        pass

    # Returns everything kept so far.
    def text(self):
        return "".join(self.parts)


# Returns repr(value) cut to REPR_CAP characters, or a stand-in when the value's own repr fails.
def show(value):
    try:
        text = repr(value)
    except Exception:
        return "<a value that can't be shown>"
    return text if len(text) <= REPR_CAP else text[: REPR_CAP - 3] + "..."


# Says whether printed text has nothing the eye would miss, such as a space at the end of a line or a tab.
def easy_to_see(text):
    return all(line.isprintable() and line == line.rstrip() for line in text.split("\n"))


# Returns printed text on its own lines, cut to PRINTED_LINE_CAP lines and REPR_CAP characters.
def show_printed(text):
    lines = text.split("\n")
    kept = "\n".join(lines[:PRINTED_LINE_CAP])
    if len(kept) > REPR_CAP:
        return kept[: REPR_CAP - 3] + "..."
    return kept + "\n..." if len(lines) > PRINTED_LINE_CAP else kept


# Says whether the parsed code passes one behavior check.
def check_behavior(tree, check):
    kind = check["kind"]
    nodes = list(ast.walk(tree))
    if kind == "usesLoop":
        return any(isinstance(n, (ast.For, ast.While)) for n in nodes)
    if kind == "usesIf":
        return any(isinstance(n, ast.If) for n in nodes)
    if kind == "noLibraryCall":
        name = check["name"]
        for n in nodes:
            if isinstance(n, ast.Call):
                f = n.func
                if (isinstance(f, ast.Name) and f.id == name) or (isinstance(f, ast.Attribute) and f.attr == name):
                    return False
        return True
    return False


# Finds the player's line for an exception: a SyntaxError in the player's file uses its own lineno, anything else the last player frame.
def player_line(exc):
    if isinstance(exc, SyntaxError) and exc.filename == PLAYER_FILE:
        return exc.lineno
    line = None
    tb = exc.__traceback__
    while tb is not None:
        if tb.tb_frame.f_code.co_filename == PLAYER_FILE:
            line = tb.tb_lineno
        tb = tb.tb_next
    return line


# Returns the line where the player's own function starts, or None when it wasn't defined in the player's code.
def def_line(fn):
    code = getattr(fn, "__code__", None)
    if code is not None and code.co_filename == PLAYER_FILE:
        return code.co_firstlineno
    return None


# Turns an exception from the player's code into the result's error fields and status; `blocked_message` is the import blocker's text and `called` is the entry the harness was calling, if any.
def describe_error(exc, blocked_message, called=None):
    message = exc.msg if isinstance(exc, SyntaxError) else str(exc)
    blocked = isinstance(exc, ImportError) and message == blocked_message
    line = player_line(exc)
    if line is None and called is not None:
        line = def_line(called)
    error = {"name": type(exc).__name__, "line": line, "message": message}
    return ("blocked" if blocked else "error"), error


# Returns the Python-style call label for a function test, such as bug_size(15).
def call_label(name, args):
    return name + "(" + ", ".join(show(a) for a in args) + ")"


# Runs the player's code against the challenge in the payload and returns the result as JSON.
def run(payload_json):
    payload = json.loads(payload_json)
    code = payload["code"]
    entry = payload["entry"]
    value_tests = payload["valueTests"]
    checks = payload["behaviorChecks"]
    blocked_message = payload["blockedMessage"]
    result = {"status": "failed", "tests": [], "behavior": [], "stdout": ""}

    try:
        compiled = compile(code, PLAYER_FILE, "exec")
        tree = ast.parse(code, PLAYER_FILE)
    except SyntaxError as exc:
        result["behavior"] = [{"kind": c["kind"], "passed": False} for c in checks]
        result["status"], result["error"] = describe_error(exc, blocked_message)
        return json.dumps(result)

    result["behavior"] = [{"kind": c["kind"], "passed": check_behavior(tree, c)} for c in checks]
    out = CappedOutput()
    namespace = {"__name__": "__main__"}
    tests = result["tests"]
    calling = None

    try:
        with redirect_stdout(out):
            exec(compiled, namespace)
            if not out.over and entry["kind"] == "function":
                name = entry["name"]
                fn = namespace.get(name)
                if not callable(fn):
                    got = "no function named " + name if fn is None else name + " is a " + type(fn).__name__ + ", not a function"
                    tests.append({"label": "def " + name, "passed": False, "expected": "a function named " + name, "got": got})
                else:
                    for vt in value_tests:
                        row = {"label": call_label(name, vt["args"]), "passed": False, "expected": show(vt["expected"]), "got": ""}
                        tests.append(row)
                        calling = fn
                        value = fn(*vt["args"])
                        calling = None
                        if out.over:
                            break
                        row["got"] = show(value)
                        row["passed"] = bool(value == vt["expected"])
    except TooMuchOutput:
        pass
    except KeyboardInterrupt:
        raise
    except BaseException as exc:
        result["status"], result["error"] = describe_error(exc, blocked_message, calling)
        if tests and tests[-1]["got"] == "":
            tests[-1]["got"] = type(exc).__name__

    result["stdout"] = out.text()
    if out.over:
        tests.append({"label": "output", "passed": False, "expected": "10,000 characters or fewer", "got": "Too much output"})
        result["status"] = "failed"
        result.pop("error", None)
        return json.dumps(result)
    if "error" in result:
        return json.dumps(result)

    if entry["kind"] == "stdout":
        printed = out.text().strip()
        for vt in value_tests:
            want = vt["stdout"].strip()
            write = show_printed if easy_to_see(want) and easy_to_see(printed) else show
            tests.append({"label": "output", "passed": printed == want, "expected": write(want), "got": write(printed)})

    all_passed = all(t["passed"] for t in tests) and all(b["passed"] for b in result["behavior"])
    result["status"] = "passed" if tests and all_passed else "failed"
    return json.dumps(result)
