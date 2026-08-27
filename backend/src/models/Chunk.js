import mongoose from 'mongoose';

const chunkSchema = new mongoose.Schema(
  {
    repoId: { type: mongoose.Schema.Types.ObjectId, ref: 'Repo', required: true },
    filePath: { type: String, required: true },
    startLine: { type: Number, required: true },
    endLine: { type: Number, required: true },
    content: { type: String, required: true },
    // Local MiniLM embedding, 384 dimensions. Stored as a plain array and
    // compared with brute-force cosine similarity - see vectorSearchService.
    embedding: { type: [Number], required: true },
  },
  { timestamps: true }
);

// Every query for retrieval fetches "all chunks for this repo" - see
// vectorSearchService's brute-force design rationale in the README.
chunkSchema.index({ repoId: 1 });

export const Chunk = mongoose.model('Chunk', chunkSchema);
