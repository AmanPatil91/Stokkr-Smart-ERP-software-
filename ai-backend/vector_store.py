import os
import json
# pyrefly: ignore [missing-import]
import faiss
import numpy as np
from embedding_service import generate_document_embeddings, generate_embedding
from knowledge_base import DATA_DIR, load_knowledge_base

FAISS_INDEX_PATH = os.path.join(DATA_DIR, "faiss_index.bin")
DOC_MAPPING_PATH = os.path.join(DATA_DIR, "doc_mapping.json")

# Global variables to hold the in-memory index and mapping
_index = None
_doc_mapping = {}

def build_index():
    """
    Builds the FAISS index from the knowledge documents, saves the index,
    and saves the mapping from FAISS IDs to document IDs.
    """
    global _index, _doc_mapping
    
    print("[Vector Store] Building FAISS index...")
    embedded_docs = generate_document_embeddings()
    if not embedded_docs:
        print("[Vector Store] No documents to index.")
        return

    # Extract embeddings and mappings
    embeddings = np.array([doc["embedding"] for doc in embedded_docs], dtype=np.float32)
    
    # Initialize FAISS Index (L2 distance)
    dimension = embeddings.shape[1]
    index = faiss.IndexFlatL2(dimension)
    
    # Add vectors to the index
    index.add(embeddings)
    
    # Create mapping: FAISS index ID -> Document data
    doc_mapping = {}
    for i, doc in enumerate(embedded_docs):
        doc_mapping[str(i)] = {
            "id": doc["id"],
            "content": doc["content"]
        }
        
    # Persist the index and mapping
    if not os.path.exists(DATA_DIR):
        os.makedirs(DATA_DIR)
        
    faiss.write_index(index, FAISS_INDEX_PATH)
    with open(DOC_MAPPING_PATH, "w", encoding="utf-8") as f:
        json.dump(doc_mapping, f, ensure_ascii=False, indent=2)
        
    _index = index
    _doc_mapping = doc_mapping
    
    print(f"[Vector Store] Built and saved FAISS index with {index.ntotal} vectors.")

def load_index():
    """
    Loads the FAISS index and the document mapping into memory.
    """
    global _index, _doc_mapping
    
    if os.path.exists(FAISS_INDEX_PATH) and os.path.exists(DOC_MAPPING_PATH):
        print("[Vector Store] Loading existing FAISS index...")
        _index = faiss.read_index(FAISS_INDEX_PATH)
        with open(DOC_MAPPING_PATH, "r", encoding="utf-8") as f:
            _doc_mapping = json.load(f)
        print(f"[Vector Store] Loaded index with {_index.ntotal} vectors.")
    else:
        print("[Vector Store] Index not found. Building a new one...")
        build_index()

def search_documents(query: str, top_k: int = 5) -> list[dict]:
    """
    Embeds the user query, searches the FAISS index, and returns the top_k most similar documents.
    Returns a list of dicts: [{"id": str, "content": str, "score": float}]
    """
    global _index, _doc_mapping
    
    if _index is None or not _doc_mapping:
        load_index()
        
    if _index is None or _index.ntotal == 0:
        print("[Vector Store] Index is empty. Cannot search.")
        return []
        
    import time
    
    # Generate query embedding
    t_emb_start = time.time()
    query_emb = np.array([generate_embedding(query)], dtype=np.float32)
    t_emb_end = time.time()
    
    # Search
    t_search_start = time.time()
    distances, indices = _index.search(query_emb, top_k)
    t_search_end = time.time()
    
    emb_ms = (t_emb_end - t_emb_start) * 1000
    search_ms = (t_search_end - t_search_start) * 1000
    print(f"[PROFILE] Embedding: {emb_ms:.0f} ms")
    print(f"[PROFILE] Retrieval: {search_ms:.0f} ms")
    
    results = []
    for dist, idx in zip(distances[0], indices[0]):
        if idx != -1: # -1 means no result
            str_idx = str(idx)
            if str_idx in _doc_mapping:
                doc_info = _doc_mapping[str_idx]
                results.append({
                    "id": doc_info["id"],
                    "content": doc_info["content"],
                    "score": float(dist)
                })
                
    return results

if __name__ == "__main__":
    build_index()
