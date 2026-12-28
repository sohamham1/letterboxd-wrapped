"""Extend the existing fictional sample profiles, preserving their historical diary rows."""
import csv
import io
import random
import zipfile
from datetime import date, timedelta
from pathlib import Path

SAMPLES = Path(__file__).resolve().parents[1] / "frontend" / "public" / "samples"
YEAR = 2026
CUTOFF = date(YEAR, 12, 28)


def read_csv(data):
    return list(csv.DictReader(io.StringIO(data.decode("utf-8-sig"))))


def write_csv(rows):
    out = io.StringIO()
    writer = csv.DictWriter(out, fieldnames=list(rows[0]))
    writer.writeheader()
    writer.writerows(rows)
    return out.getvalue().encode("utf-8")


def key(row):
    return row["Name"], row["Year"]


def main():
    archives = {}
    pool = {}
    for path in sorted(SAMPLES.glob("*.zip")):
        with zipfile.ZipFile(path) as z:
            files = {name: z.read(name) for name in z.namelist()}
        diary = read_csv(files["diary.csv"])
        archives[path] = files, diary
        for row in diary:
            pool[key(row)] = row
    for path, (files, diary) in archives.items():
        if any(row["Watched Date"].startswith(str(YEAR)) for row in diary):
            continue
        rng = random.Random(path.stem + str(YEAR))
        previous = [row for row in diary if row["Watched Date"].startswith(str(YEAR - 1))]
        known = {key(row) for row in diary}
        # Keep each persona's volume, rating tendencies and date patterns. Select new titles
        # from the existing fictional film pool rather than using any personal export.
        eligible = [row for k, row in sorted(pool.items()) if k not in known and (not row["Year"] or int(row["Year"]) <= YEAR)]
        new_rows = []
        for old in previous:
            watch = date.fromisoformat(old["Watched Date"]).replace(year=YEAR)
            watch = min(CUTOFF, max(date(YEAR, 1, 1), watch + timedelta(days=rng.randint(-2, 2))))
            if eligible and (old["Rewatch"] != "Yes" or rng.random() < 0.5):
                film = eligible.pop(rng.randrange(len(eligible)))
            else:
                film = old
            row = dict(old, Date=watch.isoformat(), Name=film["Name"], Year=film["Year"])
            row["Letterboxd URI"] = film["Letterboxd URI"]
            row["Watched Date"] = watch.isoformat()
            row["Rewatch"] = "Yes" if key(row) in known else ""
            known.add(key(row))
            new_rows.append(row)
        new_rows.sort(key=lambda r: r["Watched Date"])
        files["diary.csv"] = write_csv(diary + new_rows)
        watched = read_csv(files["watched.csv"])
        rated = read_csv(files["ratings.csv"])
        watched_map = {key(r): r for r in watched}
        rated_map = {key(r): r for r in rated}
        for row in new_rows:
            w = {k: row[k] for k in ("Date", "Name", "Year", "Letterboxd URI")}
            watched_map.setdefault(key(row), w)
            if row["Rating"]:
                rated_map[key(row)] = dict(w, Rating=row["Rating"])
        files["watched.csv"] = write_csv(list(watched_map.values()))
        files["ratings.csv"] = write_csv(list(rated_map.values()))
        with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as z:
            for name, data in files.items():
                z.writestr(name, data)
        print(path.name, len(new_rows), "fictional 2026 watches")


if __name__ == "__main__":
    main()
