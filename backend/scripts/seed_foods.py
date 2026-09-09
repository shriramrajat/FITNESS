"""
Idempotent food seed script for FITNESS OS.

Run:
  python scripts/seed_foods.py

Uniqueness: name (case-insensitive). Running twice will not create duplicates.
All macros are per 100g. Realistic Indian + common values.
"""
import sys
import os

# Allow running from the backend directory
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from decimal import Decimal
from sqlalchemy import select
from app.database import SessionLocal
from app.models.nutrition import Food

# fmt: off
FOODS = [
    # ── Dairy / Protein ───────────────────────────────────────────────────────
    {"name": "Paneer",          "cal": "265", "pro": "18.00", "carb": "6.00",  "fat": "20.00", "fib": None,    "srv": "100"},
    {"name": "Curd (Dahi)",     "cal": "98",  "pro": "11.00", "carb": "3.40",  "fat": "4.30",  "fib": None,    "srv": "100"},
    {"name": "Whole Milk",      "cal": "61",  "pro": "3.20",  "carb": "4.70",  "fat": "3.60",  "fib": None,    "srv": "200"},
    {"name": "Skimmed Milk",    "cal": "35",  "pro": "3.40",  "carb": "5.00",  "fat": "0.20",  "fib": None,    "srv": "200"},
    {"name": "Greek Yogurt",    "cal": "59",  "pro": "10.00", "carb": "3.60",  "fat": "0.40",  "fib": None,    "srv": "100"},
    {"name": "Whey Protein",    "cal": "380", "pro": "80.00", "carb": "5.00",  "fat": "4.00",  "fib": "1.00",  "srv": "30"},
    {"name": "Egg (Whole)",     "cal": "155", "pro": "13.00", "carb": "1.10",  "fat": "11.00", "fib": None,    "srv": "50"},
    {"name": "Egg White",       "cal": "52",  "pro": "11.00", "carb": "0.70",  "fat": "0.20",  "fib": None,    "srv": "30"},
    # ── Legumes / Pulses ──────────────────────────────────────────────────────
    {"name": "Roasted Chana",   "cal": "364", "pro": "19.30", "carb": "60.90", "fat": "6.00",  "fib": "17.00", "srv": "30"},
    {"name": "Moong Dal",       "cal": "334", "pro": "24.50", "carb": "56.70", "fat": "1.20",  "fib": "16.30", "srv": "40"},
    {"name": "Toor Dal",        "cal": "343", "pro": "22.00", "carb": "57.60", "fat": "1.70",  "fib": "15.00", "srv": "40"},
    {"name": "Rajma",           "cal": "333", "pro": "23.60", "carb": "60.00", "fat": "1.50",  "fib": "15.20", "srv": "40"},
    {"name": "Chickpeas",       "cal": "364", "pro": "19.30", "carb": "60.60", "fat": "6.00",  "fib": "17.00", "srv": "40"},
    {"name": "Masoor Dal",      "cal": "353", "pro": "26.00", "carb": "60.00", "fat": "1.00",  "fib": "11.00", "srv": "40"},
    {"name": "Soya Chunks",     "cal": "345", "pro": "52.00", "carb": "33.00", "fat": "0.50",  "fib": "13.00", "srv": "30"},
    # ── Nuts & Seeds ──────────────────────────────────────────────────────────
    {"name": "Peanuts",         "cal": "567", "pro": "25.80", "carb": "16.10", "fat": "49.20", "fib": "8.50",  "srv": "30"},
    {"name": "Peanut Butter",   "cal": "588", "pro": "25.00", "carb": "20.00", "fat": "50.00", "fib": "6.00",  "srv": "32"},
    {"name": "Almonds",         "cal": "579", "pro": "21.20", "carb": "21.70", "fat": "49.90", "fib": "12.50", "srv": "30"},
    # ── Grains / Carbs ────────────────────────────────────────────────────────
    {"name": "White Rice (cooked)",  "cal": "130", "pro": "2.70", "carb": "28.20", "fat": "0.30", "fib": "0.40", "srv": "150"},
    {"name": "Brown Rice (cooked)",  "cal": "111", "pro": "2.60", "carb": "22.90", "fat": "0.90", "fib": "1.80", "srv": "150"},
    {"name": "Chapati / Roti",       "cal": "297", "pro": "9.50", "carb": "56.00", "fat": "4.50", "fib": "12.60","srv": "40"},
    {"name": "Whole Wheat Atta",     "cal": "340", "pro": "12.10","carb": "71.20", "fat": "1.50", "fib": "12.50","srv": "40"},
    {"name": "Oats",                 "cal": "389", "pro": "16.90","carb": "66.30", "fat": "6.90", "fib": "10.60","srv": "40"},
    {"name": "Poha",                 "cal": "333", "pro": "7.50", "carb": "73.20", "fat": "1.00", "fib": "2.10", "srv": "40"},
    {"name": "Bread (White)",        "cal": "265", "pro": "9.00", "carb": "49.00", "fat": "3.20", "fib": "2.70", "srv": "25"},
    {"name": "Bread (Brown/Whole Wheat)", "cal": "247","pro": "13.00","carb": "41.00","fat": "4.20","fib": "7.00","srv": "25"},
    {"name": "Muesli",               "cal": "370", "pro": "10.00","carb": "64.00", "fat": "8.00", "fib": "7.00", "srv": "40"},
    # ── Vegetables ────────────────────────────────────────────────────────────
    {"name": "Potato (boiled)",  "cal": "87",  "pro": "1.90",  "carb": "20.10", "fat": "0.10", "fib": "1.80",  "srv": "150"},
    {"name": "Spinach (Palak)", "cal": "23",  "pro": "2.90",  "carb": "3.60",  "fat": "0.40", "fib": "2.20",  "srv": "100"},
    {"name": "Onion",           "cal": "40",  "pro": "1.10",  "carb": "9.30",  "fat": "0.10", "fib": "1.70",  "srv": "50"},
    {"name": "Tomato",          "cal": "18",  "pro": "0.90",  "carb": "3.90",  "fat": "0.20", "fib": "1.20",  "srv": "100"},
    {"name": "Broccoli",        "cal": "34",  "pro": "2.80",  "carb": "6.60",  "fat": "0.40", "fib": "2.60",  "srv": "100"},
    {"name": "Mixed Vegetables","cal": "65",  "pro": "3.00",  "carb": "13.50", "fat": "0.30", "fib": "3.00",  "srv": "100"},
    # ── Fruits ────────────────────────────────────────────────────────────────
    {"name": "Banana",          "cal": "89",  "pro": "1.10",  "carb": "22.80", "fat": "0.30", "fib": "2.60",  "srv": "100"},
    {"name": "Apple",           "cal": "52",  "pro": "0.30",  "carb": "13.80", "fat": "0.20", "fib": "2.40",  "srv": "150"},
    {"name": "Orange",          "cal": "47",  "pro": "0.90",  "carb": "11.80", "fat": "0.10", "fib": "2.40",  "srv": "150"},
    {"name": "Mango",           "cal": "60",  "pro": "0.80",  "carb": "15.00", "fat": "0.40", "fib": "1.60",  "srv": "100"},
    {"name": "Watermelon",      "cal": "30",  "pro": "0.60",  "carb": "7.60",  "fat": "0.20", "fib": "0.40",  "srv": "200"},
    # ── Fats / Oils ───────────────────────────────────────────────────────────
    {"name": "Olive Oil",       "cal": "884", "pro": "0.00",  "carb": "0.00",  "fat": "100.00","fib": None,   "srv": "10"},
    {"name": "Ghee",            "cal": "900", "pro": "0.00",  "carb": "0.00",  "fat": "99.50", "fib": None,   "srv": "10"},
    {"name": "Coconut Oil",     "cal": "862", "pro": "0.00",  "carb": "0.00",  "fat": "100.00","fib": None,   "srv": "10"},
]
# fmt: on


def seed():
    with SessionLocal() as db:
        seeded = 0
        skipped = 0
        for f in FOODS:
            name_lower = f["name"].lower()
            existing = db.execute(
                select(Food).where(Food.name.ilike(f["name"]))
            ).scalar_one_or_none()
            if existing:
                skipped += 1
                continue
            food = Food(
                name=f["name"],
                serving_size_g=Decimal(f["srv"]),
                calories_per_100g=Decimal(f["cal"]),
                protein_per_100g=Decimal(f["pro"]),
                carbs_per_100g=Decimal(f["carb"]),
                fat_per_100g=Decimal(f["fat"]),
                fiber_per_100g=Decimal(f["fib"]) if f["fib"] else None,
            )
            db.add(food)
            seeded += 1

        db.commit()
        print(f"Food seed complete: {seeded} added, {skipped} already existed.")


if __name__ == "__main__":
    seed()
