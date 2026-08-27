// Fixed, blurred gradient blobs behind the whole app - the "black and blue
// glass" backdrop everything else gets frosted glass panels on top of.
export default function Background() {
  return (
    <div className="bg-blobs" aria-hidden="true">
      <span className="blob blob-1" />
      <span className="blob blob-2" />
      <span className="blob blob-3" />
    </div>
  );
}
