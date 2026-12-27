"""Check an affine sweep against independent, exact point-by-point MES.

Run with Python 3.10+ and Node 22+. No Python packages are required.
"""
from collections import Counter
from copy import deepcopy
from fractions import Fraction
import json
from pathlib import Path
import random
import subprocess

ROOT = Path(__file__).resolve().parents[1]
SEED = 726583
BRIDGE = """
import fs from 'node:fs'
import {sweep,point} from './engine.mjs'
const models=JSON.parse(fs.readFileSync(0,'utf8'))
for(const {model:m,edges} of models){
  const bands=sweep(m).bands.map(({lo,hi,winners})=>({lo,hi,winners}))
  const selected=new Set()
  if(edges){
    for(const {lo,hi} of bands){
      selected.add(Math.floor((lo+hi)/2))
      for(const b of [lo,hi])for(const v of [b-1,b,b+1])
        if(v>=m.lo&&v<=m.hi)selected.add(v)
    }
  }else for(let v=m.lo;v<=m.hi;v++)selected.add(v)
  const samples=[...selected].map(b=>{
    const {order,steps}=point(m,b)
    return [b,order,steps.map(({winner,cap,payments})=>({winner,cap,payments}))]
  })
  console.log(JSON.stringify({bands,samples}))
}
"""


def require(ok, msg):
    if not ok:
        raise AssertionError(msg)


def fraction(v):
    return f"{v.numerator}/{v.denominator}"


def ceiling(cost, backers, wallets, counts):
    """Raise a common payment level until the order fills or funds run out."""
    at_level = Counter()
    for j in backers:
        at_level[wallets[j]] += counts[j]
    paying = sum(at_level.values())
    raised = previous = Fraction(0)
    for balance in sorted(at_level):
        increment = (balance - previous) * paying
        if raised + increment >= cost:
            return previous + (cost - raised) / paying
        raised += increment
        paying -= at_level[balance]
        previous = balance
    return None


def reference(model, budget, stats):
    counts = [g["count"] for g in model["groups"]]
    wallets = [Fraction(budget, sum(counts))] * len(counts)
    costs = [p["cost"] for p in model["projects"]]
    backers = [[j for j, g in enumerate(model["groups"]) if i in g["approve"]]
               for i in range(len(costs))]
    order, steps = [], []
    while True:
        candidates = []
        for i, cost in enumerate(costs):
            if i in order:
                continue
            cap = ceiling(cost, backers[i], wallets, counts)
            if cap is not None:
                raw = sum(counts[j] for j in backers[i])
                candidates.append((-cost / cap, cost, -raw, i, cap))
        if not candidates:
            break
        candidates.sort()
        if len(candidates) > 1:
            a, b = candidates[:2]
            if a[0] == b[0]:
                key = "cost" if a[1] != b[1] else "votes" if a[2] != b[2] else "index"
                stats["ties_" + key] += 1
        _, cost, _, winner, cap = candidates[0]
        charges = [Fraction(0)] * len(wallets)
        for j in backers[winner]:
            charges[j] = min(wallets[j], cap)
            wallets[j] -= charges[j]
            stats["partial_charges"] += int(0 < charges[j] < cap)
        require(sum(c * v for c, v in zip(counts, charges)) == cost, "payment sum")
        order.append(winner)
        steps.append(dict(winner=winner, cap=fraction(cap),
                          payments=[fraction(x) for x in charges]))
    require(sum(c * v for c, v in zip(counts, wallets)) + sum(costs[i] for i in order)
            == budget, "conservation")
    return order, steps


def check(model, answer, edges=False):
    stats = Counter()
    expected_lo = model["lo"]
    previous = None
    wanted = set()
    for band in answer["bands"]:
        lo, hi, winners = (band[k] for k in ("lo", "hi", "winners"))
        require(type(lo) is int and type(hi) is int and
                lo == expected_lo <= hi <= model["hi"], "gap or overlap")
        require(all(type(i) is int for i in winners) and winners == sorted(set(winners)),
                "winner indices")
        require(winners != previous, "unmerged bands")
        if previous is not None:
            stats["loss_boundaries"] += int(not set(previous).issubset(winners))
        previous, expected_lo = winners, hi + 1
        if edges:
            wanted.add((lo + hi) // 2)
            wanted.update(v for b in (lo, hi) for v in (b - 1, b, b + 1)
                          if model["lo"] <= v <= model["hi"])
        else:
            wanted.update(range(lo, hi + 1))
    require(expected_lo == model["hi"] + 1, "missing suffix")
    require(sorted(b for b, _, _ in answer["samples"]) == sorted(wanted), "sample coverage")
    for budget, actual_order, actual_steps in answer["samples"]:
        order, steps = reference(model, budget, stats)
        band = next(v for v in answer["bands"] if v["lo"] <= budget <= v["hi"])
        require(band["winners"] == sorted(order), f"funded set at {budget}")
        require(actual_order == order, f"funding order at {budget}")
        require(actual_steps == steps, f"exact cap or payment at {budget}")
        stats["points"] += 1
        stats["funded_steps"] += len(order)
    stats["bands"] += len(answer["bands"])
    return stats


def profile(costs, groups, lo, hi):
    return dict(projects=[dict(name=chr(65 + i), cost=v) for i, v in enumerate(costs)],
                groups=[dict(count=c, approve=ids) for c, ids in groups], lo=lo, hi=hi)


def cases():
    # Each secondary key changes a choice in the first three profiles.
    yield profile([2, 2, 6], [(2, [2]), (1, [1, 2]), (1, [0, 1])], 8, 8)
    yield profile([4, 3], [(2, [0, 1])], 0, 10)
    yield profile([4, 4], [(2, [1, 0])], 0, 10)
    yield profile([1], [(1, []), (1, [])], 0, 12)
    yield profile([1, 1, 3], [(2, [0, 2]), (1, [1, 2]), (2, [1, 2])], 0, 18)
    yield profile([499999999, 500000000, 999999999],
                  [(499999, [0, 2]), (500001, [1, 2])], 999999980, 1000000000)
    rng = random.Random(SEED)
    for _ in range(240):
        n = rng.randint(1, 6)
        costs = [rng.randint(1, 12) for _ in range(n)]
        groups = [(rng.randint(1, 4), rng.sample(range(n), rng.randint(0, n)))
                  for _ in range(rng.randint(1, 7))]
        yield profile(costs, groups, rng.randint(0, 5), sum(costs) + 8)


def controls(model, answer):
    def alter(path, value):
        bad = deepcopy(answer)
        node = bad
        for key in path[:-1]:
            node = node[key]
        node[path[-1]] = value
        return bad

    for bad, reason in [
        (alter(["bands", 0, "lo"], 7), "gap or overlap"),
        (alter(["bands", 0, "winners"], [0, 2]), "funded set"),
        (alter(["samples", 0, 1], [2, 0]), "funding order"),
        (alter(["samples", 0, 2, 0, "cap"], "3/1"), "exact cap"),
        (alter(["samples", 0, 2, 1, "payments", 1], "1/1"), "exact cap"),
    ]:
        try:
            check(model, bad)
        except AssertionError as exc:
            require(str(exc).startswith(reason), "wrong mutation detector")
        else:
            raise AssertionError("mutated result accepted")


def main():
    profiles = list(cases())
    local = Counter()
    amsterdam = json.loads((ROOT / "amsterdam.json").read_text())
    models = [dict(model=m, edges=False) for m in profiles]
    models.append(dict(model=amsterdam, edges=True))
    proc = subprocess.run(["node", "--input-type=module", "-e", BRIDGE], cwd=ROOT,
                          input=json.dumps(models), text=True, stdout=subprocess.PIPE, check=True)
    answers = [json.loads(line) for line in proc.stdout.splitlines()]
    require(len(answers) == len(models), "missing answers")
    for i, model in enumerate(profiles):
        try:
            local.update(check(model, answers[i]))
        except AssertionError as exc:
            raise AssertionError(f"seed {SEED}, case {i}, {model}") from exc
    controls(profiles[0], answers[0])
    require(all(local["ties_" + k] for k in ("index", "votes", "cost")), "missing tie case")
    require(local["partial_charges"] and local["loss_boundaries"], "insufficient variation")
    real = check(amsterdam, answers[-1], edges=True)
    print(json.dumps(dict(seed=SEED, random=240, fixed=6, exhaustive=local,
                          amsterdam_boundaries_and_midpoints=real, mutants_rejected=5)))


if __name__ == "__main__":
    main()
