"""
Analytics router — Phase 9.

Endpoints:
  GET /api/analytics/report?days=30&end_date=YYYY-MM-DD
  GET /api/analytics/weekly?days=30&end_date=YYYY-MM-DD

The report endpoint returns a full AnalyticsReport.
days parameter supports: 7, 14, 30, 90 (any positive integer accepted).
end_date defaults to today (local calendar date supplied by client).
"""
import datetime
from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.analytics import AnalyticsReport
from app.services.analytics_service import build_analytics_report

router = APIRouter()


@router.get("/report", response_model=AnalyticsReport)
def get_analytics_report(
    days: int = Query(30, ge=1, le=365, description="Period length in days (7, 14, 30, 90, ...)"),
    end_date: Optional[datetime.date] = Query(None, description="Period end date (YYYY-MM-DD). Defaults to today."),
    db: Session = Depends(get_db),
):
    """
    Returns a full deterministic analytics report for the selected period.

    Period: [end_date - days + 1, end_date] (inclusive, local calendar dates).
    """
    if end_date is None:
        end_date = datetime.date.today()

    return build_analytics_report(db, end_date=end_date, days=days)
