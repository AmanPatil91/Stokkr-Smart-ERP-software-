"""
ERP Data Loader — Fetches live data from Supabase ERP
Computes business metrics, and provides a context string for the AI model.
"""

import os
from collections import defaultdict
from typing import Optional
from dotenv import load_dotenv
from supabase import create_client, Client

# ═══════════════════════════════════════════════════════════════════════════════
# CONFIGURATION
# ═══════════════════════════════════════════════════════════════════════════════

AI_BACKEND_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.dirname(AI_BACKEND_DIR)
DATA_DIR = os.path.join(PROJECT_ROOT, "data")

load_dotenv(os.path.join(PROJECT_ROOT, ".env"))

SUPABASE_URL = os.environ.get("SUPABASE_URL")
SUPABASE_KEY = os.environ.get("SUPABASE_SERVICE_ROLE_KEY")

if not SUPABASE_URL or not SUPABASE_KEY:
    print("[ERP Data] WARNING: Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment.")
    supabase: Optional[Client] = None
else:
    print("[ENV] Supabase URL loaded")
    print("[ENV] Service role key loaded")
    print("[ERP Data] Using SERVICE_ROLE_KEY for Supabase (bypassing RLS).")
    supabase: Optional[Client] = create_client(SUPABASE_URL, SUPABASE_KEY)

MONTH_NAMES = [
    "", "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
]

# ═══════════════════════════════════════════════════════════════════════════════
# CACHE
# ═══════════════════════════════════════════════════════════════════════════════

_sales_cache: Optional[list] = None
_purchase_cache: Optional[list] = None

# ═══════════════════════════════════════════════════════════════════════════════
# DATA LOADING
# ═══════════════════════════════════════════════════════════════════════════════

def _load_sales() -> list:
    """Load sales records from Supabase."""
    global _sales_cache
    if _sales_cache is not None:
        return _sales_cache

    if not supabase:
        print("[ERP Data] Supabase client not initialized.")
        _sales_cache = []
        return _sales_cache

    try:
        response = supabase.table("SalesTransaction").select("*").limit(10000).execute()
        data = response.data
        print(f"[ERP] Sales records loaded: {len(data)}")
    except Exception as e:
        print(f"[ERP Data] Error fetching sales: {e}")
        _sales_cache = []
        return _sales_cache

    records = []
    for row in data:
        party = row.get("partyName") or ""
        item = row.get("productName") or ""
        amount = float(row.get("amount") or 0.0)

        if not party or not item or amount == 0:
            continue

        qty = float(row.get("quantity") or 0.0)
        date_str = row.get("date")
        month, year = 0, 0
        if date_str:
            try:
                from datetime import datetime
                dt = datetime.fromisoformat(date_str.replace("Z", "+00:00"))
                month = dt.month
                year = dt.year
            except Exception:
                pass

        records.append({
            "party_name": party,
            "item_name": item,
            "amount": amount,
            "qty": qty,
            "company_name": row.get("brand") or "",
            "month": month,
            "year": year,
        })

    _sales_cache = records
    print(f"[ERP Data] Loaded {len(records)} sales records from Supabase")
    return records


def _load_purchases() -> list:
    """Load purchase records from Supabase."""
    global _purchase_cache
    if _purchase_cache is not None:
        return _purchase_cache

    if not supabase:
        print("[ERP Data] Supabase client not initialized.")
        _purchase_cache = []
        return _purchase_cache

    try:
        response = supabase.table("PurchaseTransaction").select("*").limit(10000).execute()
        data = response.data
        print(f"[ERP] Purchase records loaded: {len(data)}")
    except Exception as e:
        print(f"[ERP Data] Error fetching purchases: {e}")
        _purchase_cache = []
        return _purchase_cache

    records = []
    for row in data:
        supplier = row.get("supplierName") or ""
        item = row.get("productName") or ""
        amount = float(row.get("amount") or 0.0)

        if not supplier or not item or amount == 0:
            continue

        qty = float(row.get("quantity") or 0.0)
        date_str = row.get("date")
        month, year = 0, 0
        if date_str:
            try:
                from datetime import datetime
                dt = datetime.fromisoformat(date_str.replace("Z", "+00:00"))
                month = dt.month
                year = dt.year
            except Exception:
                pass

        records.append({
            "supplier_name": supplier,
            "item_name": item,
            "amount": amount,
            "qty": qty,
            "company_name": row.get("brand") or "",
            "month": month,
            "year": year,
        })

    _purchase_cache = records
    print(f"[ERP Data] Loaded {len(records)} purchase records from Supabase")
    return records


# ═══════════════════════════════════════════════════════════════════════════════
# COMPUTED METRICS
# ═══════════════════════════════════════════════════════════════════════════════

def get_total_sales() -> dict:
    data = _load_sales()
    total = sum(r["amount"] for r in data)
    return {"total": total, "count": len(data)}


def get_total_purchases() -> dict:
    data = _load_purchases()
    total = sum(r["amount"] for r in data)
    return {"total": total, "count": len(data)}


def get_top_products(n: int = 5) -> list:
    data = _load_sales()
    grouped = defaultdict(lambda: {"amount": 0, "qty": 0})
    for r in data:
        grouped[r["item_name"]]["amount"] += r["amount"]
        grouped[r["item_name"]]["qty"] += r["qty"]
    sorted_items = sorted(grouped.items(), key=lambda x: x[1]["amount"], reverse=True)
    top = [{"name": k, **v} for k, v in sorted_items[:n]]
    print(f"[ERP] Top products generated: {len(top)}")
    if top:
        print(f"[ERP] Example top product: {top[0]}")
    return top


def get_top_parties(n: int = 5) -> list:
    data = _load_sales()
    grouped = defaultdict(lambda: {"amount": 0, "transactions": 0})
    for r in data:
        grouped[r["party_name"]]["amount"] += r["amount"]
        grouped[r["party_name"]]["transactions"] += 1
    sorted_items = sorted(grouped.items(), key=lambda x: x[1]["amount"], reverse=True)
    return [{"name": k, **v} for k, v in sorted_items[:n]]


def get_top_suppliers(n: int = 5) -> list:
    data = _load_purchases()
    grouped = defaultdict(lambda: {"amount": 0, "transactions": 0})
    for r in data:
        grouped[r["supplier_name"]]["amount"] += r["amount"]
        grouped[r["supplier_name"]]["transactions"] += 1
    sorted_items = sorted(grouped.items(), key=lambda x: x[1]["amount"], reverse=True)
    return [{"name": k, **v} for k, v in sorted_items[:n]]


def get_monthly_sales() -> list:
    data = _load_sales()
    grouped = defaultdict(lambda: {"total": 0, "count": 0})
    for r in data:
        if r["month"] > 0:
            grouped[r["month"]]["total"] += r["amount"]
            grouped[r["month"]]["count"] += 1
    return [
        {"month": m, "month_name": MONTH_NAMES[m] if m < len(MONTH_NAMES) else f"Month {m}", **v}
        for m, v in sorted(grouped.items())
    ]


def get_profit() -> dict:
    sales = get_total_sales()
    purchases = get_total_purchases()
    gross = sales["total"] - purchases["total"]
    margin = (gross / sales["total"] * 100) if sales["total"] > 0 else 0
    return {"gross": gross, "margin": round(margin, 1), "sales_total": sales["total"], "purchases_total": purchases["total"]}


def format_currency(n: float) -> str:
    """Format number as Indian Rupee currency."""
    return f"Rs. {n:,.2f}"


# ═══════════════════════════════════════════════════════════════════════════════
# CONTEXT BUILDER — Produces a text summary for the AI model prompt
# ═══════════════════════════════════════════════════════════════════════════════

def build_erp_context() -> str:
    """
    Build a comprehensive text summary of the ERP data
    that gets injected into the AI model's prompt as context.
    """
    sales = get_total_sales()
    purchases = get_total_purchases()
    profit = get_profit()
    top_products = get_top_products(5)
    top_parties = get_top_parties(5)
    top_suppliers = get_top_suppliers(5)
    monthly = get_monthly_sales()

    # Compute trends
    monthly_amounts = [m["total"] for m in monthly]
    avg_monthly = sum(monthly_amounts) / len(monthly_amounts) if monthly_amounts else 0

    best_month = max(monthly, key=lambda m: m["total"])["month_name"] if monthly else "N/A"
    worst_month = min(monthly, key=lambda m: m["total"])["month_name"] if monthly else "N/A"

    growth = 0
    if len(monthly_amounts) >= 2:
        prev = monthly_amounts[-2]
        curr = monthly_amounts[-1]
        growth = ((curr - prev) / prev * 100) if prev > 0 else 0

    context = f"""=== STOKKR ERP BUSINESS DATA ===

REVENUE & COSTS:
- Total Sales Revenue: {format_currency(sales['total'])} ({sales['count']} transactions)
- Total Purchase Costs: {format_currency(purchases['total'])} ({purchases['count']} transactions)
- Gross Profit: {format_currency(profit['gross'])}
- Profit Margin: {profit['margin']}%

PERFORMANCE METRICS:
- Average Monthly Sales: {format_currency(avg_monthly)}
- Best Performing Month: {best_month}
- Weakest Month: {worst_month}
- Recent Month-over-Month Growth: {growth:+.1f}%

TOP 5 SELLING PRODUCTS:
{chr(10).join(f'  {i+1}. {p["name"]} — {format_currency(p["amount"])} ({int(p["qty"])} units)' for i, p in enumerate(top_products))}

TOP 5 CUSTOMERS:
{chr(10).join(f'  {i+1}. {p["name"]} — {format_currency(p["amount"])} ({p["transactions"]} transactions)' for i, p in enumerate(top_parties))}

TOP 5 SUPPLIERS:
{chr(10).join(f'  {i+1}. {s["name"]} — {format_currency(s["amount"])} ({s["transactions"]} transactions)' for i, s in enumerate(top_suppliers))}

MONTHLY SALES BREAKDOWN:
{chr(10).join(f'  {m["month_name"]}: {format_currency(m["total"])}' for m in monthly)}

KEY OBSERVATIONS:
- Profit margin is {"healthy (above 15%)" if profit["margin"] > 15 else "below healthy threshold (15%)" if profit["margin"] > 5 else "critically low"}
- Sales trend is {"growing" if growth > 5 else "declining" if growth < -5 else "stable"}
- Cost-to-revenue ratio: {(purchases['total']/sales['total']*100) if sales['total'] > 0 else 0:.1f}%
"""
    return context.strip()

# ═══════════════════════════════════════════════════════════════════════════════
# DATA REFRESH
# ═══════════════════════════════════════════════════════════════════════════════

def refresh_erp_data() -> bool:
    """
    Clears cache, reloads data, updates knowledge base, and rebuilds FAISS index.
    """
    global _sales_cache, _purchase_cache
    _sales_cache = None
    _purchase_cache = None
    
    try:
        from knowledge_base import save_knowledge_base
        from vector_store import build_index
        
        print("[ERP Data] Refreshing data and knowledge base...")
        # Pre-load to verify it works
        _load_sales()
        _load_purchases()
        save_knowledge_base()
        build_index()
        print("[ERP Data] Refresh complete.")
        return True
    except Exception as e:
        print(f"[ERP Data] Error refreshing data: {e}")
        return False
