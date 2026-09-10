"""
Analytics router — Phase 9.

Endpoints:
  GET /api/analytics/report?days=30&end_date=YYYY-MM-DD

The report endpoint returns a full AnalyticsReport.
days parameter supports: 7, 14, 30, 90 (any positive integer accepted).
end_date is REQUIRED and must be supplied by the client in local calendar date.
"""
import datetime

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.analytics import AnalyticsReport
from app.services.analytics_service import build_analytics_report

router = APIRouter()


@router.get("/report", response_model=AnalyticsReport)
def get_analytics_report(
    end_date: datetime.date = Query(..., description="Period end date (YYYY-MM-DD). Must be supplied by client in local calendar date."),
    days: int = Query(30, ge=1, le=365, description="Period length in days (7, 14, 30, 90, ...)"),
    db: Session = Depends(get_db),
):
    """
    Returns a full deterministic analytics report for the selected period.

    Period: [end_date - days + 1, end_date] (inclusive, local calendar dates).
    """
    return build_analytics_report(db, end_date=end_date, days=days)

