from __future__ import annotations

import sys

from PySide6.QtWidgets import QApplication, QMessageBox

from .config import TargetRules, default_paths, find_repo_root
from .pipeline import ensure_magick_available
from .state import WorkflowState
from .targets import TargetResolver
from .ui import MainWindow


def main() -> int:
    app = QApplication(sys.argv)

    try:
        repo_root = find_repo_root()
        paths = default_paths(repo_root)
        rules = TargetRules()
        resolver = TargetResolver(paths.rendered_sizes_path, rules)
        resolver.load()
        ensure_magick_available()
        state = WorkflowState(paths=paths, resolver=resolver)
    except Exception as exc:
        QMessageBox.critical(None, "Startup failed", str(exc))
        return 1

    window = MainWindow(state=state, paths=paths)
    window.show()
    return app.exec()
