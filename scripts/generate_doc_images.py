"""Render the Mermaid diagrams embedded in the documentation as SVG images."""

import hashlib
import json
import os
import re
import shutil
import subprocess
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DIAGRAMS = {
    Path("docs/arquitetura.md"): (
        "architecture.svg",
        "api-sequence.svg",
        "production-deployment.svg",
        "frontend-architecture.svg",
    ),
}
MERMAID_BLOCK = re.compile(
    r"^```mermaid[ \t]*\r?\n(.*?)^```[ \t]*$",
    re.MULTILINE | re.DOTALL,
)


def main():
    renderer = shutil.which("mmdc")
    if renderer is None:
        raise SystemExit(
            "Mermaid CLI not found. Install it with "
            "`npm install --global @mermaid-js/mermaid-cli@11.4.2`."
        )

    output_dir = ROOT / "docs" / "images" / "generated"
    output_dir.mkdir(parents=True, exist_ok=True)
    config_path = ROOT / "scripts" / "mermaid-cli-config.json"
    manifest_path = ROOT / "scripts" / "mermaid-manifest.json"
    config_hash = hashlib.sha256(config_path.read_bytes()).hexdigest()
    previous_manifest = (
        json.loads(manifest_path.read_text(encoding="utf-8"))
        if manifest_path.exists()
        else {}
    )
    current_manifest = {
        "renderer": "11.4.2",
        "config_sha256": config_hash,
        "sources": {},
    }

    for markdown_path, image_names in DIAGRAMS.items():
        markdown = (ROOT / markdown_path).read_text(encoding="utf-8")
        blocks = MERMAID_BLOCK.findall(markdown)
        if len(blocks) != len(image_names):
            raise SystemExit(
                f"Expected {len(image_names)} Mermaid diagrams in {markdown_path}, "
                f"found {len(blocks)}."
            )

        source_hash = hashlib.sha256(markdown.encode("utf-8")).hexdigest()
        current_manifest["sources"][markdown_path.as_posix()] = source_hash
        if (
            previous_manifest.get("renderer") == current_manifest["renderer"]
            and previous_manifest.get("config_sha256") == config_hash
            and previous_manifest.get("sources", {}).get(markdown_path.as_posix())
            == source_hash
            and all((output_dir / name).is_file() for name in image_names)
        ):
            continue

        for diagram, image_name in zip(blocks, image_names):
            with tempfile.NamedTemporaryFile(
                mode="w", encoding="utf-8", suffix=".mmd", delete=False
            ) as source_file:
                source_file.write(diagram)
                source_path = Path(source_file.name)

            arguments = [
                renderer,
                "-i",
                str(source_path),
                "-o",
                str(output_dir / image_name),
                "-c",
                str(config_path),
                "-I",
                Path(image_name).stem,
                "--quiet",
            ]
            try:
                if os.name == "nt" and renderer.lower().endswith((".cmd", ".bat")):
                    subprocess.run(
                        subprocess.list2cmdline(arguments),
                        check=True,
                        shell=True,
                    )
                else:
                    subprocess.run(arguments, check=True)
            finally:
                source_path.unlink()

    manifest_path.write_text(
        json.dumps(current_manifest, indent=2, sort_keys=True) + "\n",
        encoding="utf-8",
    )


if __name__ == "__main__":
    main()
