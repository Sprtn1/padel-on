"""Build reproducible, local-only extension ZIPs for the Settings downloads."""
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_STORED

ROOT = Path(__file__).resolve().parents[2]
SOURCE = Path(__file__).resolve().parent
DOWNLOADS = ROOT / "downloads"
DOWNLOADS.mkdir(exist_ok=True)
for browser in ("chrome", "firefox"):
    target = DOWNLOADS / f"padel-on-whatsapp-{browser}.zip"
    with ZipFile(target, "w", compression=ZIP_STORED) as archive:
        for source, name in ((f"manifest.{browser}.json", "manifest.json"), ("background.js", "background.js"), ("content.js", "content.js"), ("whatsapp-page.js", "whatsapp-page.js")):
            info = ZipInfo(name, date_time=(2026, 1, 1, 0, 0, 0))
            info.compress_type = ZIP_STORED
            archive.writestr(info, (SOURCE / source).read_bytes())
    print(target.relative_to(ROOT))
