"""Project approval ballots onto six projects and retain counts only."""
from collections import Counter
import csv
import io
import json
import sys

rows = csv.reader(io.TextIOWrapper(sys.stdin.buffer, encoding="utf-8-sig"), delimiter=";")
for row in rows:
    if row == ["PROJECTS"]:
        break
header = next(rows)
codes = {}
projects = []
totals = []
for name in ["Pocket parks", "Paving removal", "Tree benches", "Planter seats", "Street garden", "Wall planting"]:
    rec = dict(zip(header, next(rows)))
    codes[rec["project_id"]] = len(codes)
    projects.append(dict(name=name, cost=int(rec["cost"])))
    totals.append(int(rec["votes"]))
if list(codes) != ["43228", "43237", "43211", "43205", "43218", "43253"]:
    raise ValueError("Project order changed")
for row in rows:
    if row == ["VOTES"]:
        break
column = next(rows).index("vote")
counts = Counter(tuple(sorted(codes[v] for v in row[column].split(",") if v in codes))
                 for row in rows if row)
if sum(counts.values()) != 10081 or any(
    sum(n for key, n in counts.items() if i in key) != total
    for i, total in enumerate(totals)
):
    raise ValueError("Approval totals differ")
groups = [dict(count=n, approve=key) for key, n in sorted(counts.items())]
print(json.dumps(dict(lo=0, hi=300000, projects=projects, groups=groups), separators=(",", ":")))
