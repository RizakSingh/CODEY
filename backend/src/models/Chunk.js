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
    // Missing until the background embedding stage gets to this chunk.
    embedding: { type: [Number], default: undefined },
    // sha256 of content: lets identical text reuse a vector instead of
    // computing it again, e.g. when two accounts index the same repo.
    contentHash: { type: String },
  },
  { timestamps: true }
);

// Every query for retrieval fetches "all chunks for this repo" - see
// vectorSearchService's brute-force design rationale in the README.
chunkSchema.index({ repoId: 1 });
chunkSchema.index({ contentHash: 1 }, { sparse: true });

export const Chunk = mongoose.model('Chunk', chunkSchema);
