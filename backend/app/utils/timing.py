import logging
import time
from datetime import datetime, timezone
from typing import Dict, List

logger = logging.getLogger("medease.performance")


class StageTimer:
    """
    Records structured execution timings for each pipeline stage without
    logging sensitive document contents or API credentials.
    """

    def __init__(self, document_id: str):
        self.document_id = document_id
        self.stages: List[Dict] = []

    def run(self, stage_name: str, fn, *args, **kwargs):
        started_at = datetime.now(timezone.utc).isoformat()
        t0 = time.perf_counter()
        success = False
        try:
            result = fn(*args, **kwargs)
            success = True
            return result
        finally:
            duration = round(time.perf_counter() - t0, 3)
            completed_at = datetime.now(timezone.utc).isoformat()
            entry = {
                "stage": stage_name,
                "started_at": started_at,
                "completed_at": completed_at,
                "duration_seconds": duration,
                "success": success,
            }
            self.stages.append(entry)
            logger.info(
                "[%s] %s %s: %.3fs",
                self.document_id,
                stage_name,
                "completed" if success else "failed",
                duration,
            )
