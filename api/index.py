from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import urlparse

from flask import Flask, render_template, request

if __package__:
    from .extract_pdf import extract_pdf
    from .parse_syllabus import parse_syllabus
else:
    from extract_pdf import extract_pdf
    from parse_syllabus import parse_syllabus

app = Flask(
    __name__,
    template_folder="../templates",
    static_folder="../static"
)
app.config["MAX_CONTENT_LENGTH"] = 10 * 1024 * 1024


@app.after_request
def allow_local_dashboard_upload(response):
    origin = request.headers.get("Origin")
    parsed_origin = urlparse(origin) if origin else None
    if (
        request.path == "/api/extract"
        and parsed_origin
        and parsed_origin.scheme in {"http", "https"}
        and parsed_origin.hostname in {"localhost", "127.0.0.1"}
    ):
        response.headers["Access-Control-Allow-Origin"] = origin
        response.headers["Vary"] = "Origin"
    return response


@app.get("/api/health")
@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/api/extract")
def extract_syllabus():
    file = request.files.get("syllabus")

    if not file or not file.filename:
        return {"error": "Choose a syllabus PDF to continue."}, 400

    if not file.filename.lower().endswith(".pdf"):
        return {"error": "Upload a PDF file to continue."}, 400

    try:
        with TemporaryDirectory() as folder:
            path = Path(folder) / "syllabus.pdf"
            file.save(path)
            text = extract_pdf(path)
    except Exception:
        app.logger.exception("PDF extraction failed")
        return {"error": "This PDF could not be read. Try another file."}, 400

    try:
        items = parse_syllabus(text)
    except Exception:
        app.logger.exception("AI extraction failed")
        return {"error": "We could not extract assignments from this PDF. Please try again."}, 502

    items.sort(
        key=lambda item: (
            item["due_date"] is None,
            item["due_date"] or "",
            item["due_time"] or "",
            item["title"]
        )
    )

    review_count = sum(
        1 for item in items
        if not item["due_date"]
        or not item["due_time"]
        or not item["timezone"]
        or item["candidate_dates"]
    )

    return {
        "filename": file.filename,
        "items": items,
        "review_count": review_count,
    }


@app.route("/")
def home():
    return render_template("index.html")


@app.route("/upload", methods=["POST"])
def upload():
    file = request.files.get("syllabus")

    if not file or not file.filename:
        return "Please choose a PDF.", 400

    if not file.filename.lower().endswith(".pdf"):
        return "Please upload a PDF file.", 400

    try:
        with TemporaryDirectory() as folder:
            path = Path(folder) / "syllabus.pdf"
            file.save(path)
            text = extract_pdf(path)
    except Exception:
        app.logger.exception("PDF extraction failed")
        return "This PDF could not be read. Try another file.", 400

    try:
        items = parse_syllabus(text)
    except Exception:
        app.logger.exception("AI extraction failed")
        return (
            "Assignment extraction failed. Return to the homepage "
            "and try again. See the terminal for error details.",
            502
        )

    items.sort(
        key=lambda item: (
            item["due_date"] is None,
            item["due_date"] or "",
            item["due_time"] or "",
            item["title"]
        )
    )

    review_count = sum(
        1 for item in items
        if not item["due_date"]
        or not item["due_time"]
        or not item["timezone"]
        or item["candidate_dates"]
    )

    return render_template(
        "review.html",
        items=items,
        filename=file.filename,
        review_count=review_count
    )


@app.errorhandler(413)
def too_large(error):
    if request.path == "/api/extract":
        return {"error": "Choose a PDF smaller than 10 MB."}, 413
    return "Please choose a PDF smaller than 10 MB.", 413


if __name__ == "__main__":
    app.run(port=5328)
