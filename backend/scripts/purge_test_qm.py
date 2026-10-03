import sys
import os

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.database import SessionLocal
from app.models.nutrition import QuickMeal, QuickMealItem, WeeklyMealPlanOption

def purge_test_qm():
    with SessionLocal() as db:
        test_qms = db.query(QuickMeal).filter(QuickMeal.name.ilike("%Test QM%")).all()
        count = len(test_qms)
        for qm in test_qms:
            db.query(WeeklyMealPlanOption).filter(WeeklyMealPlanOption.quick_meal_id == qm.id).delete()
            db.query(QuickMealItem).filter(QuickMealItem.quick_meal_id == qm.id).delete()
            db.delete(qm)
        db.commit()
        print(f"Purged {count} 'Test QM' records safely from database.")

if __name__ == "__main__":
    purge_test_qm()
