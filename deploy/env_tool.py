#!/usr/bin/env python3
"""Change values in .env files without printing them. Used by rotate-key.sh and set-server-env.sh.

  env_tool.py swap NAME FILE...  stdin: old value, then new value, one per line.
                                 Changes NAME=<old> to NAME=<new> in every file that has it.
  env_tool.py set NAME FILE...   stdin: new value. Sets NAME=<new>, adding the line if missing.
  env_tool.py get NAME FILE...   Writes the value from the first file that has NAME to stdout,
                                 so a script can pass it along. Exits 1 if no file has it.

swap and set print the path of each file they changed and nothing else.
"""
import pathlib
import re
import sys


def read_value(line, name):
    if not line.startswith(name + '='):
        return None
    return line[len(name) + 1:].strip().strip('"').strip("'")


def main():
    if len(sys.argv) < 4 or sys.argv[1] not in ('swap', 'set', 'get'):
        sys.exit(__doc__)
    action, name, files = sys.argv[1], sys.argv[2], sys.argv[3:]
    if not re.fullmatch(r'[A-Z][A-Z0-9_]*', name):
        sys.exit(f'{name} is not a valid setting name')

    paths = [pathlib.Path(f).expanduser() for f in files]
    paths = [p for p in paths if p.is_file()]

    if action == 'get':
        for path in paths:
            for line in path.read_text().splitlines():
                value = read_value(line, name)
                if value:
                    sys.stdout.write(value)
                    return
        sys.exit(1)

    values = sys.stdin.read().split('\n')
    if action == 'swap':
        old, new = values[0].strip(), values[1].strip() if len(values) > 1 else ''
        if not old:
            sys.exit('no old value given')
    else:
        old, new = None, values[0].strip()
    if not new:
        sys.exit('no new value given')

    for path in paths:
        lines = path.read_text().split('\n')
        changed = False
        found = False
        for i, line in enumerate(lines):
            value = read_value(line, name)
            if value is None:
                continue
            found = True
            if action == 'set' or value == old:
                lines[i] = f'{name}={new}'
                changed = True
        if action == 'set' and not found:
            if lines and lines[-1] == '':
                lines.insert(len(lines) - 1, f'{name}={new}')
            else:
                lines.append(f'{name}={new}')
            changed = True
        if changed:
            path.write_text('\n'.join(lines))
            print(path)


main()
