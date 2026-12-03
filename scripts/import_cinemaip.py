import os
import json
import urllib.request
import urllib.parse
import urllib.error
from datetime import date

CINEMA_URL = "https://cinemaip-api-48276813435.asia-south1.run.app/v1/boxoffice/charts?days=60&limit=25"
SUPABASE_URL = os.environ["SUPABASE_URL"].rstrip("/")
SUPABASE_SECRET = os.environ["SUPABASE_SECRET_KEY"]
CINEMAIP_KEY = os.environ["CINEMAIP_API_KEY"]

DB_HEADERS = {
    "apikey": SUPABASE_SECRET,
    "Authorization": "Bearer " + SUPABASE_SECRET,
    "Content-Type": "application/json",
    "Prefer": "return=representation",
}


def http(url, method="GET", data=None, headers=None):
    body = json.dumps(data).encode() if data is not None else None
    req = urllib.request.Request(url, data=body, method=method, headers=headers or {})
    try:
        with urllib.request.urlopen(req, timeout=60) as response:
            content = response.read()
            return json.loads(content) if content else []
    except urllib.error.HTTPError as e:
        detail = e.read().decode(errors="replace")[:500]
        raise RuntimeError(f"Request failed: HTTP {e.code} - {detail}")


def db(table, params, method="GET", data=None):
    query = urllib.parse.urlencode(params)
    return http(f"{SUPABASE_URL}/rest/v1/{table}?{query}", method, data, DB_HEADERS)


def day_number(collection_date, release):
    if not release:
        return None
    diff = (date.fromisoformat(collection_date) - date.fromisoformat(release)).days + 1
    return diff if diff > 0 else None


def main():
    cinema = http(CINEMA_URL, headers={"X-API-Key": CINEMAIP_KEY})
    movies = cinema.get("movies")
    if not isinstance(movies, list):
        raise RuntimeError("CinemaIP response has no movie list")

    saved_movies = 0
    saved_reports = 0

    for movie in movies:
        cpid = str(movie["cpid"])
        title = movie["title"]
        release = movie.get("release_date")

        movie_data = {
            "cinemaip_id": cpid,
            "title": title,
            "industry": "India",
            "release_date": release,
        }

        existing = db("movies", {"cinemaip_id": f"eq.{cpid}", "select": "id"})
        if existing:
            movie_id = existing[0]["id"]
            db("movies", {"id": f"eq.{movie_id}"}, "PATCH", movie_data)
        else:
            created = db("movies", {}, "POST", movie_data)
            if not created:
                raise RuntimeError(f"Could not save movie: {title}")
            movie_id = created[0]["id"]

        saved_movies += 1

        for daily in movie.get("daily", []):
            collection_date = daily["date"]
            day_net = round(float(daily.get("net_revenue") or 0) / 10000000, 4)

            report = {
                "movie_id": movie_id,
                "report_date": collection_date,
                "collection_date": collection_date,
                "day_number": day_number(collection_date, release),
                "day_india_net_cr": day_net,
                "india_net_cr": None,
                "india_gross_cr": None,
                "overseas_gross_cr": None,
                "worldwide_gross_cr": None,
                "source_name": "CinemaIP",
                "source_url": "https://cinemaip.ai/data-api",
                "report_status": "Estimate",
            }

            old = db("collection_reports", {
                "movie_id": f"eq.{movie_id}",
                "report_date": f"eq.{collection_date}",
                "source_name": "eq.CinemaIP",
                "select": "id",
            })

            if old:
                db("collection_reports", {"id": f"eq.{old[0]['id']}"}, "PATCH", report)
            else:
                db("collection_reports", {}, "POST", report)

            saved_reports += 1

    print(f"CinemaIP movies processed: {saved_movies}")
    print(f"Daily reports processed: {saved_reports}")
    print("CinemaIP import completed successfully.")


if __name__ == "__main__":
    main()
