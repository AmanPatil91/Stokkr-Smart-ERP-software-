import os
os.chdir(os.path.dirname(os.path.abspath(__file__)))

from erp_data import refresh_erp_data
from retriever import retrieve_context

print("1. Refreshing ERP data and generating FAISS index...")
success = refresh_erp_data()
if not success:
    print("Failed to refresh ERP data.")
    exit(1)

print("\n2. Testing Retrieval...")
query = "How can I improve profit?"
print(f"Query: {query}")
result = retrieve_context(query)
print("Sources:", result['sources'])
print("Best Score:", result['best_score'])
print("Context:", result['context_text'])

print("\nAll tests completed.")
