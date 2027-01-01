import mongoose from 'mongoose';

const repoSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    url: { type: String, required: true },
    githubOwner: { type: String, required: true },
    githubRepo: { type: String, required: true },
    status: {
      type: String,
      enum: ['pending', 'indexing', 'ready', 'failed'],
      default: 'pending',
    },
    fileCount: { type: Number, default: 0 },
    chunkCount: { type: Number, default: 0 },
    // Progress. Repos indexed before these existed don't have them.
    filesDone: { type: Number },
    filesTotal: { type: Number },
    embeddedCount: { type: Number },
    error: { type: String, default: null },
  },
  { timestamps: true }
);

repoSchema.index({ owner: 1, createdAt: -1 });

export const Repo = mongoose.model('Repo', repoSchema);
