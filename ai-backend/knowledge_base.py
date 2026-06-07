import json
import os
from erp_data import (
    get_total_sales,
    get_total_purchases,
    get_profit,
    get_top_products,
    get_top_parties,
    get_top_suppliers,
    get_monthly_sales,
    format_currency
)

DATA_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data")
KNOWLEDGE_DOCS_PATH = os.path.join(DATA_DIR, "knowledge_documents.json")

def generate_knowledge_documents():
    """Generates a list of knowledge chunks from ERP data."""
    docs = []

    try:
        # Sales Summary
        sales = get_total_sales()
        if sales['count'] > 0:
            docs.append({
                "id": "sales_summary",
                "content": f"Total sales are {format_currency(sales['total'])} generated from {sales['count']} transactions."
            })
        
        # Purchases Summary
        purchases = get_total_purchases()
        if purchases['count'] > 0:
            docs.append({
                "id": "purchases_summary",
                "content": f"Total purchases are {format_currency(purchases['total'])} generated from {purchases['count']} transactions."
            })

        # Profit Analysis
        if sales['count'] > 0 and purchases['count'] > 0:
            profit = get_profit()
            docs.append({
                "id": "profit_analysis",
                "content": f"The gross profit is {format_currency(profit['gross'])} with a profit margin of {profit['margin']}%. The total sales are {format_currency(profit['sales_total'])} and total purchases are {format_currency(profit['purchases_total'])}."
            })

            # Recommendation based on profit
            if profit['margin'] < 15:
                docs.append({
                    "id": "profit_recommendation_low",
                    "content": f"Business recommendation: The current profit margin is {profit['margin']}%, which is below the healthy 15% threshold. Key recommendations: 1. Negotiate better supplier rates. 2. Review pricing on high-volume items. 3. Reduce waste. 4. Focus on high-margin products."
                })
            else:
                docs.append({
                    "id": "profit_recommendation_healthy",
                    "content": f"Business recommendation: The profit margin is {profit['margin']}%, which is healthy. Continue optimizing costs to maintain efficiency."
                })
            
            cost_ratio = (purchases['total'] / sales['total'] * 100) if sales['total'] > 0 else 0
            docs.append({
                "id": "cost_ratio_analysis",
                "content": f"The cost-to-revenue ratio is {cost_ratio:.1f}%."
            })

        # Top Products
        top_products = get_top_products(10)
        if top_products:
            prod_lines = ", ".join([f"{p['name']} ({format_currency(p['amount'])}, {int(p['qty'])} units)" for p in top_products])
            docs.append({
                "id": "top_products",
                "content": f"The top selling products by revenue are: {prod_lines}."
            })
            
            # Additional chunk for best product
            best_prod = top_products[0]
            share = (best_prod['amount'] / sales['total'] * 100) if sales.get('total', 0) > 0 else 0
            docs.append({
                "id": "best_product_insight",
                "content": f"The number 1 best selling product is {best_prod['name']} which accounts for {share:.1f}% of total revenue with {int(best_prod['qty'])} units sold."
            })

        # Top Customers (Parties)
        top_parties = get_top_parties(10)
        if top_parties:
            party_lines = ", ".join([f"{p['name']} ({format_currency(p['amount'])}, {p['transactions']} transactions)" for p in top_parties])
            docs.append({
                "id": "top_customers",
                "content": f"The top customers (parties) driving revenue are: {party_lines}."
            })

        # Top Suppliers
        top_suppliers = get_top_suppliers(10)
        if top_suppliers:
            sup_lines = ", ".join([f"{s['name']} ({format_currency(s['amount'])}, {s['transactions']} transactions)" for s in top_suppliers])
            docs.append({
                "id": "top_suppliers",
                "content": f"The top suppliers are: {sup_lines}."
            })

        # Monthly Sales
        monthly_sales = get_monthly_sales()
        if monthly_sales:
            month_lines = ", ".join([f"{m['month_name']} ({format_currency(m['total'])})" for m in monthly_sales])
            docs.append({
                "id": "monthly_sales_breakdown",
                "content": f"Monthly sales breakdown: {month_lines}."
            })
            
            amounts = [m['total'] for m in monthly_sales]
            avg = sum(amounts) / len(amounts) if amounts else 0
            best = max(monthly_sales, key=lambda m: m['total'])
            worst = min(monthly_sales, key=lambda m: m['total'])
            
            docs.append({
                "id": "monthly_sales_insights",
                "content": f"The average monthly sales are {format_currency(avg)}. The best performing month is {best['month_name']} with {format_currency(best['total'])}. The weakest month is {worst['month_name']} with {format_currency(worst['total'])}."
            })

            if len(amounts) >= 2:
                trend = amounts[-1] - amounts[-2]
                growth = ((amounts[-1] - amounts[-2]) / amounts[-2] * 100) if amounts[-2] > 0 else 0
                predicted = max(0, avg + trend * 0.5)
                docs.append({
                    "id": "sales_trend_forecast",
                    "content": f"Recent month-over-month sales growth is {growth:+.1f}%. The sales trend is {'upward' if trend >= 0 else 'downward'}. Predicted sales for next month are {format_currency(predicted)}."
                })

        # General Business Advice based on data
        docs.append({
            "id": "general_business_advice",
            "content": "General strategies to improve sales and grow the business: 1. Ensure top-selling products are always available in stock. 2. Expand customer base beyond current top accounts to reduce dependency. 3. Use monthly trends to plan promotions strategically during weaker months. 4. Reduce operational waste and negotiate with top suppliers."
        })

    except Exception as e:
        print(f"[Knowledge Base] Error generating documents: {e}")

    return docs


def save_knowledge_base():
    """Generates documents and saves them to a JSON file."""
    docs = generate_knowledge_documents()
    if not os.path.exists(DATA_DIR):
        os.makedirs(DATA_DIR)
        
    with open(KNOWLEDGE_DOCS_PATH, "w", encoding="utf-8") as f:
        json.dump(docs, f, indent=2, ensure_ascii=False)
    
    print(f"[Knowledge Base] Saved {len(docs)} documents to {KNOWLEDGE_DOCS_PATH}")
    return docs

def load_knowledge_base():
    """Loads knowledge documents from the JSON file."""
    if os.path.exists(KNOWLEDGE_DOCS_PATH):
        with open(KNOWLEDGE_DOCS_PATH, "r", encoding="utf-8") as f:
            return json.load(f)
    return []

if __name__ == "__main__":
    save_knowledge_base()
