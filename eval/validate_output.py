import json
from pathlib import Path
import sys

from jsonschema import validate, ValidationError

root = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(root))
from api.syllabus_schema import SYLLABUS_SCHEMA

path = root / "syllabi" / "TDM101 Syllabus_ai_response.txt"

try:
    data = json.loads(path.read_text(encoding="utf-8"))
    validate(instance=data, schema=SYLLABUS_SCHEMA)
    print(f"Schema passed! Found {len(data['items'])} items.")
except json.JSONDecodeError as error:
    print("The response is not valid JSON:", error)
except ValidationError as error:
    print("Schema check failed:", error.message)
    print("Location:", list(error.absolute_path))
