from vector_store import search_documents

def retrieve_context(query: str, top_k: int = 5) -> dict:
    """
    Retrieves the most relevant documents for the given query using the FAISS vector store.
    Returns a dictionary containing the formatted text, the sources, and the best score.
    """
    try:
        results = search_documents(query, top_k=top_k)
        
        if not results:
            return {
                "context_text": "No relevant business knowledge found.",
                "sources": [],
                "best_score": 0.0
            }
            
        formatted_docs = []
        sources = []
        best_score = results[0]["score"] if results else 0.0
        
        for idx, res in enumerate(results):
            # FAISS L2 distance: lower is more similar. 
            # We can just list the content.
            formatted_docs.append(f"Document {idx+1} ({res['id']}):\n{res['content']}")
            sources.append(res["id"])
            
        context_text = "\n\n".join(formatted_docs)
        
        return {
            "context_text": context_text,
            "sources": sources,
            "best_score": best_score
        }
    except Exception as e:
        print(f"[Retriever] Error during retrieval: {e}")
        return {
            "context_text": "Error retrieving business knowledge.",
            "sources": [],
            "best_score": 0.0
        }

if __name__ == "__main__":
    test_query = "How can I improve profit?"
    res = retrieve_context(test_query)
    print("Test Query:", test_query)
    print("Sources:", res["sources"])
    print("Context:\n", res["context_text"])
