import json
import re
import sqlite3
from pathlib import Path


DB = Path.home() / ".codex" / "logs_2.sqlite"


def scrub(value: object) -> str:
    text = str(value)
    text = re.sub(r"(?i)(authorization|access[_-]?token|refresh[_-]?token|api[_-]?key)[=: ]+[^\s,;]+", r"\1=***", text)
    text = re.sub(r"(?i)bearer\s+[A-Za-z0-9._~+\-/]+=*", "Bearer ***", text)
    return text[:4000]


connection = sqlite3.connect(f"file:{DB}?mode=ro", uri=True)
tables = connection.execute(
    "SELECT name, sql FROM sqlite_master WHERE type='table' ORDER BY name"
).fetchall()

print("SCHEMA")
for name, sql in tables:
    print(name, scrub(sql))

print("MATCHES")
for name, _ in tables:
    columns = connection.execute(f'PRAGMA table_info("{name}")').fetchall()
    text_columns = [row[1] for row in columns if str(row[2]).upper() in {"TEXT", "", "JSON"}]
    for column in text_columns:
        try:
            query = (
                f'SELECT rowid, "{column}" FROM "{name}" '
                f'WHERE lower(CAST("{column}" AS TEXT)) LIKE ? '
                f'ORDER BY rowid DESC LIMIT 30'
            )
            rows = connection.execute(query, ("%stream disconnected%",)).fetchall()
            for rowid, value in rows:
                print(json.dumps({"table": name, "rowid": rowid, "column": column, "value": scrub(value)}, ensure_ascii=False))
        except sqlite3.DatabaseError:
            pass
