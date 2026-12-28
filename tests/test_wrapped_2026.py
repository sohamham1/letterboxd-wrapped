import csv
import io
import unittest
import zipfile
from pathlib import Path
from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient
from api import main


def entry(name, date, rating=8, rewatch=False, year="2025"):
    return {
        "film_name": name, "film_year": year,
        "watched_date": date, "rating": rating, "rewatch": rewatch,
    }


class Wrapped2026Tests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(main.app)
        self.patches = [
            patch.object(main, "_resolve_boxd_urls_concurrently", new_callable=AsyncMock),
            patch.object(main, "get_movie_cache", return_value={}),
            patch.object(main, "save_movie_cache"),
            patch.object(main, "batch_lookup_imdb_metadata", return_value={}),
            patch.object(main, "_time_remaining_seconds", return_value=0),
            patch.object(main, "_normalize_flavor_profile", side_effect=lambda year, raw: (raw, {})),
            patch.object(main, "get_db_metadata_context", return_value=("unavailable", "test")),
        ]
        for p in self.patches:
            p.start()
            self.addCleanup(p.stop)
        self.addCleanup(main.upload_sessions.clear)

    def upload(self, rows):
        return self.client.post("/api/user/test-fixture/process", json={
            "username": "test-fixture", "entries": rows,
        })

    def test_2026_default_and_historical_switch(self):
        response = self.upload([
            entry("A", "2025-12-31", 7), entry("A", "2026-02-01", 10),
            entry("A", "2026-02-02", 6, True), entry("B", "2026-02-02", None),
            entry("C", "2026-02-03", 8, year="2026"),
            entry("D", "2027-01-01"),
        ])
        self.assertEqual(response.status_code, 200, response.text)
        payload = response.json()
        self.assertEqual(payload["availableYears"], [2025, 2026])
        self.assertEqual(payload["defaultYear"], 2026)
        w = payload["wrapped"]
        self.assertEqual(w["stats"]["totalFilms"], 4)
        self.assertAlmostEqual(w["stats"]["averageRating"], 4.)
        self.assertEqual(w["watchStreaks"]["longestStreak"], 3)
        self.assertEqual(w["rewatchData"]["totalRewatches"], 1)
        self.assertEqual(sum(d["count"] for d in w["activityData"]), 4)
        self.assertEqual(sum(d["count"] for d in w["dayOfWeek"]["breakdown"]), 4)
        self.assertEqual(w["decades"][0]["count"], 4)
        self.assertEqual(w["narrative"][0]["month"], "February")
        self.assertEqual(w["narrative"][-1]["month"], "February")
        self.assertEqual(w["topFilms"][0]["rating"], 5.)
        self.assertEqual(len(w["topFilms"]), 2)
        past = self.client.post("/api/user/test-fixture/process/year", json={
            "sessionId": payload["sessionId"], "year": 2025,
        })
        self.assertEqual(past.status_code, 200)
        self.assertEqual(past.json()["wrapped"]["year"], 2025)
        self.assertEqual(past.json()["wrapped"]["stats"]["totalFilms"], 1)

    def test_latest_available_and_empty_invalid_export(self):
        self.assertEqual(self.upload([entry("A", "2024-02-29")]).json()["defaultYear"], 2024)
        self.assertEqual(self.upload([]).status_code, 400)
        self.assertEqual(self.upload([entry("A", "2026-02-30")]).status_code, 400)
        self.assertEqual(self.upload([entry("A", "2026-02-01", 15)]).status_code, 400)
        self.assertEqual(self.upload([entry("A", "2019-01-01")]).status_code, 400)

    def test_enriched_metadata_aggregation(self):
        metadata = {
            ("A", 2025): {"runtime": 90, "genres": ["Drama"], "directors": ["Director A"], "actors": ["Actor A"]},
            ("B", 2026): {"runtime": 150, "genres": ["Action"], "directors": ["Director B"], "actors": ["Actor A", "Actor B"]},
        }
        with patch.object(main, "batch_lookup_imdb_metadata", return_value=metadata):
            r = self.upload([entry("A", "2026-04-01"), entry("B", "2026-04-02", year="2026"), entry("A", "2026-04-03", rewatch=True)])
        self.assertEqual(r.status_code, 200, r.text)
        w = r.json()["wrapped"]
        self.assertEqual(w["stats"]["totalHours"], 5)
        self.assertEqual(w["topDirectors"][0], {"name": "Director A", "count": 2})
        self.assertEqual(w["topActors"][0], {"name": "Actor A", "count": 3})
        self.assertEqual(w["genres"][0]["name"], "Drama")
        self.assertEqual(w["genres"][0]["count"], 2)

    def test_only_letterboxd_urls_are_used_for_metadata(self):
        self.assertTrue(main._is_letterboxd_uri("https://boxd.it/abc"))
        self.assertFalse(main._is_letterboxd_uri("https://evil.example/boxd.it/abc"))
        self.assertFalse(main._is_letterboxd_uri("http://boxd.it/abc"))
        self.assertFalse(main._is_letterboxd_uri("https://boxd.it@evil.example/path"))
        self.assertNotIn("https://evil.example/boxd.it/abc", main._film_url_candidates("a-2026", "https://evil.example/boxd.it/abc"))

    def test_unrated_diary(self):
        r = self.upload([entry("A", "2026-03-03", None)])
        self.assertEqual(r.status_code, 200, r.text)
        w = r.json()["wrapped"]
        self.assertEqual(w["stats"]["averageRating"], 0)
        self.assertEqual(w["topFilms"], [])

    def test_fictional_samples_have_2026_and_prior_years(self):
        for p in (Path(__file__).resolve().parents[1] / "frontend/public/samples").glob("*.zip"):
            with zipfile.ZipFile(p) as z:
                rows = list(csv.DictReader(io.StringIO(z.read("diary.csv").decode())))
                self.assertEqual({r["Watched Date"][:4] for r in rows}, {str(y) for y in range(2020, 2027)})
