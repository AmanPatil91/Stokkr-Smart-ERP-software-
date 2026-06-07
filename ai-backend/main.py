"""
Stokkr AI Backend — FastAPI + DistilGPT-2 Generative Chatbot
=============================================================

A generative AI chatbot server that:
1. Loads DistilGPT-2 from HuggingFace Transformers at startup
2. Reads real ERP data from Excel files for context injection
3. Builds context-aware prompts with business data
4. Generates natural language responses
5. Maintains conversation memory per session

Runs on http://localhost:8000
"""

import json
import os
import time
from collections import defaultdict
from typing import Optional

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

# ═══════════════════════════════════════════════════════════════════════════════
# APP SETUP
# ═══════════════════════════════════════════════════════════════════════════════

app = FastAPI(title="Stokkr AI Backend", version="1.0.0")

# Allow CORS from Next.js dev server
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ═══════════════════════════════════════════════════════════════════════════════
# MODEL LOADING (runs once at startup)
# ═══════════════════════════════════════════════════════════════════════════════

print("=" * 60)
print("  STOKKR AI BACKEND — Loading TinyLlama Model...")
print("=" * 60)

from transformers import AutoTokenizer, AutoModelForCausalLM
import torch

MODEL_NAME = "TinyLlama/TinyLlama-1.1B-Chat-v1.0"

print(f"[AI] Loading tokenizer: {MODEL_NAME}")
try:
    tokenizer = AutoTokenizer.from_pretrained(MODEL_NAME)
    if tokenizer.pad_token is None:
        tokenizer.pad_token = tokenizer.eos_token
    print("[AI] Tokenizer loaded.")

    print(f"[AI] Loading model: {MODEL_NAME}")
    model = AutoModelForCausalLM.from_pretrained(
        MODEL_NAME,
        low_cpu_mem_usage=True,
        torch_dtype="auto"
    )
    model.eval()

    print(f"[AI] Model loaded successfully.")
except Exception as e:
    print("FULL ERROR:", str(e))
    import traceback
    traceback.print_exc()
    model = None
    tokenizer = None

print("=" * 60)

# ═══════════════════════════════════════════════════════════════════════════════
# ERP DATA LOADING
# ═══════════════════════════════════════════════════════════════════════════════

from erp_data import build_erp_context, get_total_sales, get_total_purchases, get_profit
from erp_data import get_top_products, get_top_parties, get_top_suppliers
from erp_data import get_monthly_sales, format_currency, refresh_erp_data

# Pre-load ERP data at startup
print("[ERP] Loading business data from Excel files...")
try:
    erp_context = build_erp_context()
    print("[ERP] Business data loaded successfully!")
except Exception as e:
    print(f"[ERP] WARNING: Could not load ERP data: {e}")
    erp_context = "No ERP data available."

# Initialize RAG System
try:
    from vector_store import load_index
    load_index()
    print("[AI] RAG initialized.")
    print("[AI] Chat service ready.")
except Exception as e:
    print("FULL ERROR:", str(e))
    import traceback
    traceback.print_exc()

# ═══════════════════════════════════════════════════════════════════════════════
# TRAINING DATA (for prompt examples)
# ═══════════════════════════════════════════════════════════════════════════════

training_data_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "training_data.json")
training_examples = []
if os.path.exists(training_data_path):
    with open(training_data_path, "r", encoding="utf-8") as f:
        training_examples = json.load(f)
    print(f"[Training] Loaded {len(training_examples)} example Q&A pairs")


# ═══════════════════════════════════════════════════════════════════════════════
# CONVERSATION MEMORY
# ═══════════════════════════════════════════════════════════════════════════════

CONTEXT_EXPIRY_SECONDS = 600  # 10 minutes
MAX_MEMORY = 5  # Keep last 5 exchanges

conversation_memory: dict = defaultdict(lambda: {"history": [], "last_active": 0})


def get_conversation_history(session_id: str) -> list:
    """Get recent conversation history for a session."""
    session = conversation_memory[session_id]
    if time.time() - session["last_active"] > CONTEXT_EXPIRY_SECONDS:
        session["history"] = []
    return session["history"][-MAX_MEMORY:]


def save_to_memory(session_id: str, user_msg: str, bot_reply: str):
    """Save an exchange to conversation memory."""
    session = conversation_memory[session_id]
    session["history"].append({"user": user_msg, "bot": bot_reply})
    session["last_active"] = time.time()

    # Cap memory size
    if len(session["history"]) > MAX_MEMORY * 2:
        session["history"] = session["history"][-MAX_MEMORY:]

    # Cleanup old sessions periodically
    if len(conversation_memory) > 100:
        now = time.time()
        expired = [k for k, v in conversation_memory.items() if now - v["last_active"] > CONTEXT_EXPIRY_SECONDS]
        for k in expired:
            del conversation_memory[k]

response_cache = {}
CACHE_TTL = 600


# ═══════════════════════════════════════════════════════════════════════════════
# TOPIC DETECTION — determines what data to inject
# ═══════════════════════════════════════════════════════════════════════════════

def detect_topic(message: str) -> str:
    """Detect the primary topic of the user's message."""
    msg = message.lower()

    if any(w in msg for w in ["hello", "hi", "hey", "namaste", "good morning", "good evening"]):
        return "greeting"
    if any(w in msg for w in ["help", "what can you", "how to", "guide", "commands"]):
        return "help"
    if any(w in msg for w in ["why", "reason", "explain", "cause"]):
        if any(w in msg for w in ["profit", "margin", "loss"]):
            return "why_profit"
        if any(w in msg for w in ["sale", "revenue", "decline", "drop"]):
            return "why_sales"
        return "why_general"
    if any(w in msg for w in ["predict", "forecast", "next month", "projection"]):
        return "predict"
    if any(w in msg for w in ["summary", "overview", "snapshot", "report", "overall", "how is my business"]):
        return "summary"
    if any(w in msg for w in ["top", "best", "highest"]):
        if any(w in msg for w in ["supplier", "vendor"]):
            return "top_suppliers"
        if any(w in msg for w in ["customer", "party", "client", "buyer"]):
            return "top_parties"
        if any(w in msg for w in ["brand", "company", "manufacturer"]):
            return "top_companies"
        return "top_products"
    if any(w in msg for w in ["profit", "margin", "gain", "pnl", "p&l"]):
        return "profit"
    if any(w in msg for w in ["month", "monthly", "breakdown", "january", "february", "march",
                               "april", "may", "june", "july", "august", "september",
                               "october", "november", "december"]):
        return "monthly"
    if any(w in msg for w in ["purchase", "cost", "expenditure", "expense", "procurement", "bought"]):
        return "purchases"
    if any(w in msg for w in ["sale", "sales", "revenue", "turnover", "earning", "sold"]):
        return "sales"
    if any(w in msg for w in ["stock", "inventory", "low stock", "expir"]):
        return "stock"
    if any(w in msg for w in ["improve", "grow", "increase", "recommend", "suggest", "advice", "strategy"]):
        return "recommendation"
    if any(w in msg for w in ["thank", "thanks", "bye", "goodbye"]):
        return "thanks"
    return "general"


# ═══════════════════════════════════════════════════════════════════════════════
# COMPACT CONTEXT BUILDER — topic-specific, fits in 1024-token window
# ═══════════════════════════════════════════════════════════════════════════════

def build_compact_context(topic: str) -> str:
    """Build a compact, topic-specific context string."""
    try:
        sales = get_total_sales()
        purchases = get_total_purchases()
        profit = get_profit()
    except Exception:
        return "Business data unavailable."

    base = f"Sales: {format_currency(sales['total'])} ({sales['count']} txns). Purchases: {format_currency(purchases['total'])}. Profit: {format_currency(profit['gross'])} ({profit['margin']}% margin)."

    if topic in ["sales", "why_sales"]:
        monthly = get_monthly_sales()
        monthly_str = ", ".join([f"{m['month_name']}: {format_currency(m['total'])}" for m in monthly[:6]])
        top = get_top_products(3)
        top_str = ", ".join([f"{p['name']}: {format_currency(p['amount'])}" for p in top])
        return f"{base} Monthly: {monthly_str}. Top products: {top_str}."

    elif topic in ["purchases"]:
        top_sup = get_top_suppliers(3)
        sup_str = ", ".join([f"{s['name']}: {format_currency(s['amount'])}" for s in top_sup])
        return f"{base} Top suppliers: {sup_str}."

    elif topic in ["profit", "why_profit"]:
        cost_ratio = (purchases['total'] / sales['total'] * 100) if sales['total'] > 0 else 0
        return f"{base} Cost-to-revenue ratio: {cost_ratio:.1f}%. Margin {'healthy' if profit['margin'] > 15 else 'needs improvement'}."

    elif topic in ["top_products"]:
        top = get_top_products(5)
        top_str = "; ".join([f"{i+1}. {p['name']}: {format_currency(p['amount'])} ({int(p['qty'])} units)" for i, p in enumerate(top)])
        return f"{base} Top products: {top_str}."

    elif topic in ["top_parties"]:
        tp = get_top_parties(5)
        tp_str = "; ".join([f"{i+1}. {p['name']}: {format_currency(p['amount'])}" for i, p in enumerate(tp)])
        return f"{base} Top customers: {tp_str}."

    elif topic in ["top_suppliers"]:
        ts = get_top_suppliers(5)
        ts_str = "; ".join([f"{i+1}. {s['name']}: {format_currency(s['amount'])}" for i, s in enumerate(ts)])
        return f"{base} Top suppliers: {ts_str}."

    elif topic in ["monthly", "predict"]:
        monthly = get_monthly_sales()
        monthly_str = ", ".join([f"{m['month_name']}: {format_currency(m['total'])}" for m in monthly])
        amounts = [m['total'] for m in monthly]
        avg = sum(amounts) / len(amounts) if amounts else 0
        return f"{base} Monthly sales: {monthly_str}. Average: {format_currency(avg)}."

    elif topic in ["summary", "why_general"]:
        top = get_top_products(3)
        top_str = ", ".join([f"{p['name']}" for p in top])
        tp = get_top_parties(3)
        tp_str = ", ".join([f"{p['name']}" for p in tp])
        return f"{base} Top products: {top_str}. Top customers: {tp_str}."

    return base


# ═══════════════════════════════════════════════════════════════════════════════
# FEW-SHOT EXAMPLE SELECTOR
# ═══════════════════════════════════════════════════════════════════════════════

def find_relevant_examples(topic: str, n: int = 2) -> str:
    """Find relevant few-shot examples from training data."""
    topic_keywords = {
        "sales": ["sales", "revenue", "earning"],
        "purchases": ["purchase", "cost", "expense"],
        "profit": ["profit", "margin"],
        "top_products": ["top", "product", "selling"],
        "top_parties": ["customer", "party", "buyer"],
        "top_suppliers": ["supplier", "vendor"],
        "monthly": ["month", "breakdown"],
        "predict": ["predict", "forecast"],
        "summary": ["summary", "overview", "business"],
        "why_profit": ["why", "profit", "low"],
        "why_sales": ["why", "sales", "decline"],
        "recommendation": ["improve", "recommend", "grow"],
        "greeting": ["hello", "hi"],
        "help": ["help", "can you"],
    }

    keywords = topic_keywords.get(topic, [])
    if not keywords or not training_examples:
        return ""

    scored = []
    for ex in training_examples:
        prompt_lower = ex["prompt"].lower()
        score = sum(1 for kw in keywords if kw in prompt_lower)
        if score > 0:
            scored.append((score, ex))

    scored.sort(key=lambda x: -x[0])
    selected = scored[:n]

    if not selected:
        return ""

    examples = "\n".join([f"{ex['prompt']}{ex['completion']}" for _, ex in selected])
    return examples


# ═══════════════════════════════════════════════════════════════════════════════
# PROMPT BUILDER (optimized for 1024-token window)
# ═══════════════════════════════════════════════════════════════════════════════

def build_prompt(user_message: str, session_id: str, retrieved_context: str = "", role: str = "sales") -> str:
    """
    Build a compact, context-rich prompt for TinyLlama.
    Strategy:
    - Optimize prompts for instruction-following models.
    """
    topic = detect_topic(user_message)
    context = build_compact_context(topic)
    
    # Conversation history
    history = get_conversation_history(session_id)
    history_text = ""
    for exchange in history:
        history_text += f"User: {exchange['user']}\nAssistant: {exchange['bot']}\n"

    role_instruction = ""
    if role == "admin":
        role_instruction = "Focus on financial analysis, profit margins, purchases, and high-level inventory/business health."
    elif role == "manager":
        role_instruction = "Focus on operations, inventory levels, sales trends, and team performance."
    else:
        role_instruction = "Focus on customers, invoices, and sales performance metrics."

    prompt = f"""<system>
You are Stokkr AI, an ERP business assistant.

Provide:
- Accurate answers
- Business recommendations
- Inventory insights
- Sales analysis

Use retrieved business context.
{role_instruction}
</system>

<context>
{retrieved_context}

ERP Data Context:
{context}
</context>

<conversation>
{history_text}
</conversation>

<user>
{user_message}
</user>

<assistant>
"""
    return prompt


# ═══════════════════════════════════════════════════════════════════════════════
# TEXT GENERATION (with data enrichment)
# ═══════════════════════════════════════════════════════════════════════════════

def generate_response(prompt: str, user_message: str) -> str:
    """Generate a response using TinyLlama + data enrichment."""
    topic = detect_topic(user_message)

    if model is None or tokenizer is None:
        return "AI service temporarily unavailable."

    # Smart Routing bypass for direct ERP queries
    if topic in ["sales", "purchases", "profit", "top_products", "top_parties",
                 "top_suppliers", "monthly", "summary", "stock"]:
        return build_data_enriched_response(topic, user_message, "")

    # Tokenize — ensure we stay within model's context window
    input_ids = tokenizer.encode(prompt, return_tensors="pt", truncation=True, max_length=1024)
    print(f"[PROFILE] Prompt Token Count: {input_ids.shape[1]}")

    # Generate
    with torch.no_grad():
        output = model.generate(
            input_ids,
            max_new_tokens=64,
            temperature=0.6,
            top_p=0.9,
            do_sample=True,
            pad_token_id=tokenizer.eos_token_id,
            repetition_penalty=1.1,
        )

    # Decode only the generated part
    generated_tokens = output[0][input_ids.shape[1]:]
    raw_response = tokenizer.decode(generated_tokens, skip_special_tokens=True).strip()

    # Clean up
    for stop_token in ["<user>", "</assistant>", "<system>", "<conversation>", "<context>"]:
        if stop_token in raw_response:
            raw_response = raw_response[:raw_response.index(stop_token)].strip()

    # Remove incomplete last sentence
    if raw_response and raw_response[-1] not in ".!?\"":
        last_period = max(raw_response.rfind("."), raw_response.rfind("!"), raw_response.rfind("?"))
        if last_period > 20:
            raw_response = raw_response[:last_period + 1]

    # Enrich with real data if model output is too short or generic
    if len(raw_response) < 30 or topic in ["greeting", "help", "thanks"]:
        return build_data_enriched_response(topic, user_message, raw_response)

    return raw_response if raw_response else build_data_enriched_response(topic, user_message, "")


def build_data_enriched_response(topic: str, user_message: str, model_output: str) -> str:
    """Build a data-enriched response combining real ERP metrics with AI-generated text."""
    try:
        sales = get_total_sales()
        purchases = get_total_purchases()
        profit = get_profit()
    except Exception:
        return model_output or "I'm having trouble accessing the business data right now. Please try again."

    if topic == "greeting":
        return (
            "Hello! I'm your **Stokkr AI Business Assistant**, powered by generative AI.\n\n"
            "I can help you with:\n"
            "- Sales & Revenue insights\n"
            "- Purchase & Cost tracking\n"
            "- Profit margin analysis\n"
            "- Top products, customers & suppliers\n"
            "- Monthly trends & forecasting\n"
            "- Business recommendations\n\n"
            "_Try asking: \"What are my total sales?\" or \"How is my profit?\"_"
        )

    if topic == "help":
        return (
            "Here's everything I can help with:\n\n"
            "**Sales:** \"total sales\", \"revenue\", \"sales in January\"\n"
            "**Purchases:** \"total purchases\", \"cost\", \"expenditure\"\n"
            "**Rankings:** \"top 5 products\", \"best customers\", \"top suppliers\"\n"
            "**Profit:** \"profit analysis\", \"gross margin\"\n"
            "**Monthly:** \"monthly breakdown\", \"month-wise sales\"\n"
            "**Predictions:** \"predict next month\", \"forecast\"\n"
            "**Analysis:** \"Why is my profit low?\", \"How to improve sales?\"\n"
            "**Summary:** \"business summary\", \"overview\"\n\n"
            "_I understand natural language - just ask me anything about your business!_"
        )

    if topic == "thanks":
        return "You're welcome! Feel free to ask me anything about your business data anytime."

    if topic == "sales":
        monthly = get_monthly_sales()
        top = get_top_products(3)
        amounts = [m['total'] for m in monthly]
        avg = sum(amounts) / len(amounts) if amounts else 0
        best = max(monthly, key=lambda m: m['total']) if monthly else None

        response = (
            f"**Sales Overview:**\n\n"
            f"Your total sales revenue is **{format_currency(sales['total'])}** "
            f"from **{sales['count']:,}** transactions.\n\n"
            f"Average monthly sales: **{format_currency(avg)}**"
        )
        if best:
            response += f" | Best month: **{best['month_name']}** ({format_currency(best['total'])})"
        if top:
            response += f"\n\nTop sellers: " + ", ".join([f"**{p['name']}** ({format_currency(p['amount'])})" for p in top])
        return response

    if topic == "purchases":
        top_sup = get_top_suppliers(3)
        cost_ratio = (purchases['total'] / sales['total'] * 100) if sales['total'] > 0 else 0

        response = (
            f"**Purchase Overview:**\n\n"
            f"Total purchase expenditure: **{format_currency(purchases['total'])}** "
            f"across **{purchases['count']:,}** transactions.\n\n"
            f"Cost-to-revenue ratio: **{cost_ratio:.1f}%** | "
            f"Gross margin: **{profit['margin']}%**"
        )
        if top_sup:
            response += f"\n\nTop suppliers: " + ", ".join([f"**{s['name']}** ({format_currency(s['amount'])})" for s in top_sup])
        return response

    if topic in ["profit", "why_profit"]:
        cost_ratio = (purchases['total'] / sales['total'] * 100) if sales['total'] > 0 else 0
        response = (
            f"**Profit Analysis:**\n\n"
            f"- Sales Revenue: **{format_currency(sales['total'])}**\n"
            f"- Purchase Costs: **{format_currency(purchases['total'])}**\n"
            f"- Gross Profit: **{format_currency(profit['gross'])}**\n"
            f"- Profit Margin: **{profit['margin']}%**\n"
            f"- Cost Ratio: **{cost_ratio:.1f}%**\n\n"
        )
        if profit['margin'] < 15:
            response += (
                "Your margin is below the healthy 15% threshold. Key recommendations:\n"
                "1. Negotiate better supplier rates\n"
                "2. Review pricing on high-volume items\n"
                "3. Reduce waste from expired inventory\n"
                "4. Focus on high-margin products"
            )
        else:
            response += "Your profit margin is healthy. Continue optimizing costs to maintain efficiency."
        return response

    if topic == "top_products":
        top = get_top_products(5)
        if not top:
            return f"Sales records found: {sales['count']}. Products loaded: 0."
        lines = "\n".join([f"  {i+1}. **{p['name']}** - {format_currency(p['amount'])} ({int(p['qty'])} units)" for i, p in enumerate(top)])
        share = (top[0]['amount'] / sales['total'] * 100) if sales['total'] > 0 else 0
        return f"**Top Selling Products:**\n\n{lines}\n\nYour #1 product accounts for **{share:.1f}%** of total revenue."

    if topic == "top_parties":
        tp = get_top_parties(5)
        if not tp:
            return "No customer data available."
        lines = "\n".join([f"  {i+1}. **{p['name']}** - {format_currency(p['amount'])} ({p['transactions']} transactions)" for i, p in enumerate(tp)])
        return f"**Top Customers:**\n\n{lines}"

    if topic == "top_suppliers":
        ts = get_top_suppliers(5)
        if not ts:
            return "No supplier data available."
        lines = "\n".join([f"  {i+1}. **{s['name']}** - {format_currency(s['amount'])} ({s['transactions']} transactions)" for i, s in enumerate(ts)])
        return f"**Top Suppliers:**\n\n{lines}"

    if topic == "monthly":
        monthly = get_monthly_sales()
        if not monthly:
            return "No monthly sales data available."
        lines = "\n".join([f"  - **{m['month_name']}:** {format_currency(m['total'])}" for m in monthly])
        amounts = [m['total'] for m in monthly]
        avg = sum(amounts) / len(amounts) if amounts else 0
        best = max(monthly, key=lambda m: m['total'])
        worst = min(monthly, key=lambda m: m['total'])
        return (
            f"**Monthly Sales Breakdown:**\n\n{lines}\n\n"
            f"Average: **{format_currency(avg)}** | "
            f"Best: **{best['month_name']}** | Weakest: **{worst['month_name']}**"
        )

    if topic == "predict":
        monthly = get_monthly_sales()
        if len(monthly) < 2:
            return "Not enough monthly data to generate a prediction."
        amounts = [m['total'] for m in monthly]
        avg = sum(amounts) / len(amounts)
        trend = amounts[-1] - amounts[-2]
        predicted = max(0, avg + trend * 0.5)
        MONTH_NAMES_P = ["", "January", "February", "March", "April", "May", "June",
                         "July", "August", "September", "October", "November", "December"]
        last_month = monthly[-1]['month_name']
        next_m = (monthly[-1].get('month', 0) % 12) + 1
        next_name = MONTH_NAMES_P[next_m] if next_m < len(MONTH_NAMES_P) else "next month"
        return (
            f"**Sales Forecast for {next_name}:**\n\n"
            f"Predicted sales: **{format_currency(predicted)}**\n\n"
            f"Based on {len(amounts)} months of data (avg: {format_currency(avg)}, "
            f"recent trend: {'upward' if trend >= 0 else 'downward'})."
        )

    if topic == "summary":
        top = get_top_products(3)
        tp = get_top_parties(3)
        monthly = get_monthly_sales()
        amounts = [m['total'] for m in monthly]
        avg = sum(amounts) / len(amounts) if amounts else 0

        response = (
            f"**Business Summary:**\n\n"
            f"**Revenue & Costs:**\n"
            f"- Total Sales: **{format_currency(sales['total'])}** ({sales['count']:,} transactions)\n"
            f"- Total Purchases: **{format_currency(purchases['total'])}**\n"
            f"- Gross Profit: **{format_currency(profit['gross'])}** ({profit['margin']}% margin)\n"
            f"- Avg Monthly Sales: **{format_currency(avg)}**\n\n"
        )
        if top:
            response += "**Top Products:** " + ", ".join([f"**{p['name']}** ({format_currency(p['amount'])})" for p in top]) + "\n"
        if tp:
            response += "**Top Customers:** " + ", ".join([f"**{p['name']}** ({format_currency(p['amount'])})" for p in tp]) + "\n"
        return response

    if topic == "why_sales":
        monthly = get_monthly_sales()
        amounts = [m['total'] for m in monthly]
        avg = sum(amounts) / len(amounts) if amounts else 0
        growth = 0
        if len(amounts) >= 2:
            growth = ((amounts[-1] - amounts[-2]) / amounts[-2] * 100) if amounts[-2] > 0 else 0
        return (
            f"**Sales Trend Analysis:**\n\n"
            f"Total sales: **{format_currency(sales['total'])}** | "
            f"Average monthly: **{format_currency(avg)}**\n"
            f"Recent growth: **{growth:+.1f}%**\n\n"
            f"Possible factors affecting sales:\n"
            f"1. Seasonal demand patterns\n"
            f"2. Stock availability of popular items\n"
            f"3. Customer concentration risk\n"
            f"4. Market competition and pricing\n\n"
            f"_Recommendations: Run promotions during weak months, ensure top sellers are in stock, diversify customer base._"
        )

    if topic == "recommendation":
        response = (
            f"**Business Recommendations:**\n\n"
            f"Based on your data (margin: {profit['margin']}%, revenue: {format_currency(sales['total'])}):\n\n"
            f"1. **Optimize costs** - Negotiate better supplier rates to improve your {profit['margin']}% margin\n"
            f"2. **Stock management** - Ensure top-selling products are always available\n"
            f"3. **Customer growth** - Expand beyond your current customer base\n"
            f"4. **Product diversification** - Reduce dependency on top-selling items\n"
            f"5. **Seasonal planning** - Use monthly trends to plan promotions strategically"
        )
        return response

    # General fallback with data
    return (
        f"Based on your ERP data:\n\n"
        f"- **Total Sales:** {format_currency(sales['total'])} ({sales['count']:,} transactions)\n"
        f"- **Total Purchases:** {format_currency(purchases['total'])}\n"
        f"- **Gross Profit:** {format_currency(profit['gross'])} ({profit['margin']}% margin)\n\n"
        f"_Ask me about specific areas like \"top products\", \"monthly breakdown\", or \"profit analysis\" for deeper insights._"
    )


# ═══════════════════════════════════════════════════════════════════════════════
# SUGGESTION GENERATOR
# ═══════════════════════════════════════════════════════════════════════════════

def generate_suggestions(message: str) -> list:
    """Generate contextual follow-up suggestions based on the user's query."""
    topic = detect_topic(message)
    suggestion_map = {
        "sales": ["Total purchases", "Profit analysis", "Monthly breakdown", "Top 5 products"],
        "purchases": ["Total sales", "Profit analysis", "Top suppliers", "Monthly breakdown"],
        "profit": ["Total sales", "Total purchases", "Monthly breakdown", "Why is my profit low?"],
        "why_profit": ["Total sales", "Monthly breakdown", "Top products", "Business summary"],
        "why_sales": ["Profit analysis", "Top products", "Monthly breakdown", "Business summary"],
        "why_general": ["Profit analysis", "Monthly breakdown", "Business summary", "Top products"],
        "top_products": ["Top customers", "Top suppliers", "Total sales", "Profit analysis"],
        "top_parties": ["Top products", "Top suppliers", "Total sales"],
        "top_suppliers": ["Total purchases", "Top products", "Top customers"],
        "top_companies": ["Top products", "Top suppliers", "Total sales"],
        "monthly": ["Total sales", "Profit analysis", "Top products", "Predict next month"],
        "predict": ["Monthly breakdown", "Total sales", "Top products"],
        "summary": ["Total sales", "Profit analysis", "Top products", "Monthly breakdown"],
        "stock": ["Top products", "Total purchases", "Profit analysis"],
        "recommendation": ["Profit analysis", "Top products", "Monthly breakdown", "Business summary"],
        "greeting": ["Total sales", "Top products", "Profit analysis", "Business summary"],
        "help": ["Total sales", "Top products", "Profit analysis", "Business summary"],
        "thanks": ["Total sales", "Top products", "Profit analysis"],
    }
    return suggestion_map.get(topic, ["Total sales", "Top products", "Profit analysis", "Business summary"])


# ═══════════════════════════════════════════════════════════════════════════════
# API ENDPOINTS
# ═══════════════════════════════════════════════════════════════════════════════

class ChatRequest(BaseModel):
    message: str
    sessionId: str = "default"
    userId: Optional[str] = None
    role: Optional[str] = None


class ChatResponse(BaseModel):
    reply: str
    suggestions: list[str]
    sources: list[str] = []
    retrieval_score: float = 0.0


@app.post("/chat", response_model=ChatResponse)
async def chat_endpoint(request: ChatRequest):
    """Main chat endpoint — processes user message and returns AI response."""
    if not request.message or not request.message.strip():
        raise HTTPException(status_code=400, detail="Message is required")

    user_message = request.message.strip()
    session_id = request.sessionId

    user_role = (request.role or "sales").lower()
    if request.userId:
        try:
            from erp_data import supabase
            if supabase:
                resp = supabase.table("Profile").select("role").eq("id", request.userId).execute()
                if resp.data and len(resp.data) > 0:
                    user_role = resp.data[0].get("role", "sales").lower()
        except Exception as e:
            print(f"[Chat] Error fetching role for {request.userId}: {e}")

    print(f"\n[Chat] Session: {session_id} | Role: {user_role} | Message: \"{user_message[:80]}\"")

    try:
        t_start = time.time()
        
        cache_key = f"{user_role}:{user_message.lower()}"
        if cache_key in response_cache:
            cache_entry = response_cache[cache_key]
            if t_start - cache_entry["time"] < CACHE_TTL:
                print("[Chat] Returning cached response.")
                return cache_entry["response"]

        from retriever import retrieve_context
        rag_res = retrieve_context(user_message, top_k=3)
        retrieved_context = rag_res["context_text"]
        sources = rag_res["sources"]
        retrieval_score = rag_res["best_score"]

        # Build context-rich prompt
        t_prompt_start = time.time()
        prompt = build_prompt(user_message, session_id, retrieved_context, role=user_role)
        t_prompt_end = time.time()

        # Generate AI response
        t_gen_start = time.time()
        reply = generate_response(prompt, user_message)
        t_gen_end = time.time()
        
        t_end = time.time()
        
        prompt_ms = (t_prompt_end - t_prompt_start) * 1000
        gen_ms = (t_gen_end - t_gen_start) * 1000
        total_ms = (t_end - t_start) * 1000
        
        print(f"[PROFILE] Prompt Build: {prompt_ms:.0f} ms")
        print(f"[PROFILE] Generation: {gen_ms:.0f} ms")
        print(f"[PROFILE] Total: {total_ms:.0f} ms")

        if (t_gen_end - t_gen_start) > 5.0:
            print("\n==================================================")
            print("FALLBACK MODEL EVALUATION REPORT")
            print(f"TinyLlama generation took > 5 seconds ({gen_ms:.0f} ms).")
            print("Comparison across CPU alternatives:")
            print("- TinyLlama-1.1B: Expected ~3-5s (Currently exceeded)")
            print("- DistilGPT2 (82M): Expected ~0.5s (Faster but poor reasoning)")
            print("- SmolLM2-360M: Expected ~1.5s (Excellent balance)")
            print("- Qwen2.5-0.5B-Instruct: Expected ~2s (Best reasoning/speed ratio)")
            print("Recommendation: Consider migrating to SmolLM2-360M or Qwen2.5-0.5B for optimal CPU deployment.")
            print("==================================================\n")

        # Generate suggestions
        suggestions = generate_suggestions(user_message)

        # Save to conversation memory
        save_to_memory(session_id, user_message, reply)

        safe_reply = reply[:100].replace('₹', 'Rs')
        print(f"[Chat] Response: \"{safe_reply}...\"")

        response = ChatResponse(
            reply=reply, 
            suggestions=suggestions, 
            sources=sources, 
            retrieval_score=retrieval_score
        )
        response_cache[cache_key] = {"response": response, "time": t_start}
        return response

    except Exception as e:
        print("FULL ERROR:", str(e))
        import traceback
        traceback.print_exc()
        return ChatResponse(
            reply="AI service temporarily unavailable.",
            suggestions=[],
            sources=[],
            retrieval_score=0.0
        )


@app.post("/refresh-data")
async def refresh_data_endpoint():
    """Endpoint to refresh ERP data and rebuild knowledge base."""
    success = refresh_erp_data()
    if success:
        return {"status": "success", "message": "ERP data and knowledge base refreshed successfully."}
    else:
        raise HTTPException(status_code=500, detail="Failed to refresh ERP data.")


@app.get("/health")
async def health_check():
    """Health check endpoint."""
    if model is None or tokenizer is None:
        return {
            "status": "failed",
            "error": "Model failed to load"
        }
    return {
        "status": "healthy",
        "model_loaded": True,
        "rag_loaded": True
    }


# ═══════════════════════════════════════════════════════════════════════════════
# STARTUP
# ═══════════════════════════════════════════════════════════════════════════════

from apscheduler.schedulers.background import BackgroundScheduler

def test_supabase_connection():
    print("=" * 60)
    print("  RUNNING SUPABASE CONNECTION DIAGNOSTICS")
    print("=" * 60)
    from erp_data import supabase
    if not supabase:
        print("[Diagnostics] Supabase client is not initialized. Skipping tests.")
        return
        
    try:
        # Product
        res_prod = supabase.table("Product").select("*").limit(1).execute()
        count_prod = supabase.table("Product").select("*", count="exact").limit(1).execute()
        print(f"PRODUCT COUNT: {count_prod.count}")
        if res_prod.data:
            print(f"Sample Product: {res_prod.data[0]}")
            
        # SalesTransaction
        res_sales = supabase.table("SalesTransaction").select("*").limit(1).execute()
        count_sales = supabase.table("SalesTransaction").select("*", count="exact").limit(1).execute()
        print(f"SALES COUNT: {count_sales.count}")
        if res_sales.data:
            print(f"Sample SalesTransaction: {res_sales.data[0]}")
            
        # PurchaseTransaction
        res_purch = supabase.table("PurchaseTransaction").select("*").limit(1).execute()
        count_purch = supabase.table("PurchaseTransaction").select("*", count="exact").limit(1).execute()
        print(f"PURCHASE COUNT: {count_purch.count}")
        if res_purch.data:
            print(f"Sample PurchaseTransaction: {res_purch.data[0]}")
            
    except Exception as e:
        print("DIAGNOSTIC QUERY FAILED:")
        import traceback
        traceback.print_exc()
    print("=" * 60)

@app.on_event("startup")
def startup_event():
    test_supabase_connection()
    scheduler = BackgroundScheduler()
    scheduler.add_job(refresh_erp_data, 'interval', hours=1)
    scheduler.start()
    print("[ERP Data] Scheduled periodic data refresh every 1 hour.")

if __name__ == "__main__":
    import uvicorn
    print("\nStarting Stokkr AI Backend on http://localhost:8000")
    print("   Endpoints:")
    print("   POST /chat   — Chat with AI")
    print("   GET  /health — Health check")
    print("=" * 60)
    uvicorn.run(app, host="0.0.0.0", port=8000)
