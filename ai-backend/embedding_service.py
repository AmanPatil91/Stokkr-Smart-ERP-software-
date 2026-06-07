import os
import json
from sentence_transformers import SentenceTransformer
from knowledge_base import KNOWLEDGE_DOCS_PATH, load_knowledge_base

MODEL_NAME = "all-MiniLM-L6-v2"

# Load the model lazily or globally
print(f"[Embedding Service] Loading SentenceTransformer model: {MODEL_NAME}")
model = SentenceTransformer(MODEL_NAME)

def generate_embedding(text: str) -> list[float]:
    """Generates an embedding for a single string of text."""
    embedding = model.encode(text, convert_to_numpy=True)
    return embedding.tolist()

def generate_document_embeddings() -> list[dict]:
    """
    Loads knowledge documents, generates embeddings for each,
    and returns a list of dictionaries with id, content, and embedding.
    """
    docs = load_knowledge_base()
    if not docs:
        print("[Embedding Service] No knowledge documents found. Please generate them first.")
        return []

    print(f"[Embedding Service] Generating embeddings for {len(docs)} documents...")
    embedded_docs = []
    
    # We can batch encode for efficiency
    contents = [doc["content"] for doc in docs]
    embeddings = model.encode(contents, convert_to_numpy=True)

    for i, doc in enumerate(docs):
        embedded_docs.append({
            "id": doc["id"],
            "content": doc["content"],
            "embedding": embeddings[i].tolist()
        })
        
    print(f"[Embedding Service] Successfully generated {len(embedded_docs)} embeddings.")
    return embedded_docs

if __name__ == "__main__":
    generate_document_embeddings()
