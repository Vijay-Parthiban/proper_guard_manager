type FieldRow = {
  field: string
  type: string
  description: string
}

type ValidateEndpointCardProps = {
  anchorId: string
  title: string
  purpose: string
  methodAndPath: string
  fullUrl: string
  fieldRows: FieldRow[]
  exampleJson: string
  curlCommand: string
}

export const ValidateEndpointCard = ({
  anchorId,
  title,
  purpose,
  methodAndPath,
  fullUrl,
  fieldRows,
  exampleJson,
  curlCommand,
}: ValidateEndpointCardProps) => {
  const handleCopyJson = async () => {
    await navigator.clipboard.writeText(exampleJson)
  }

  const handleCopyCurl = async () => {
    await navigator.clipboard.writeText(curlCommand)
  }

  const handleCopyUrl = async () => {
    await navigator.clipboard.writeText(fullUrl)
  }

  return (
    <section className="pg-card pg-card-interactive p-5 space-y-5 animate-[var(--animate-pg-in-fast)]" aria-labelledby={anchorId}>
      <div>
        <h2 id={anchorId} className="font-display text-lg font-semibold text-ink">
          {title}
        </h2>
        <p className="text-sm text-ink-muted mt-2 leading-relaxed">{purpose}</p>
      </div>

      <div>
        <div className="text-[10px] font-mono font-medium uppercase tracking-[0.2em] text-ink-muted mb-1.5">Method &amp; path</div>
        <code className="text-sm text-aegean font-mono">{methodAndPath}</code>
      </div>

      <div>
        <div className="flex justify-between items-center gap-2 mb-1.5">
          <div className="text-[10px] font-mono font-medium uppercase tracking-[0.2em] text-ink-muted">Full URL</div>
          <button type="button" onClick={() => void handleCopyUrl()} className="pg-btn-secondary px-2.5 py-1 text-xs">
            Copy URL
          </button>
        </div>
        <pre className="text-xs overflow-x-auto text-ink whitespace-pre-wrap break-all bg-surface-0 rounded-lg p-3 border border-line font-mono">
          {fullUrl}
        </pre>
      </div>

      <div>
        <div className="text-[10px] font-mono font-medium uppercase tracking-[0.2em] text-ink-muted mb-2">Headers (required)</div>
        <ul className="text-sm text-ink space-y-1 font-mono text-xs">
          <li>
            <span className="text-ink-muted">Authorization:</span> Bearer &lt;your endpoint token&gt;
          </li>
          <li>
            <span className="text-ink-muted">Content-Type:</span> application/json
          </li>
        </ul>
      </div>

      <div>
        <div className="text-[10px] font-mono font-medium uppercase tracking-[0.2em] text-ink-muted mb-2">JSON body fields</div>
        <div className="overflow-x-auto rounded-lg border border-line">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="border-b border-line bg-surface-2/80 text-ink-muted">
                <th className="px-3 py-2 font-semibold">Field</th>
                <th className="px-3 py-2 font-semibold">Type</th>
                <th className="px-3 py-2 font-semibold">Description</th>
              </tr>
            </thead>
            <tbody className="text-ink">
              {fieldRows.map((row) => (
                <tr key={row.field} className="border-b border-line/60 last:border-0">
                  <td className="px-3 py-2 font-mono text-aegean/95">{row.field}</td>
                  <td className="px-3 py-2 font-mono text-ink-muted">{row.type}</td>
                  <td className="px-3 py-2">{row.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div>
        <div className="flex justify-between items-center gap-2 mb-1.5">
          <div className="text-[10px] font-mono font-medium uppercase tracking-[0.2em] text-ink-muted">Example JSON body</div>
          <button type="button" onClick={() => void handleCopyJson()} className="pg-btn-primary px-2.5 py-1 text-xs">
            Copy JSON
          </button>
        </div>
        <pre className="text-xs overflow-x-auto text-ink whitespace-pre-wrap bg-surface-0 rounded-lg p-3 border border-line max-h-56 overflow-y-auto pg-scroll font-mono">
          {exampleJson}
        </pre>
      </div>

      <div>
        <div className="flex justify-between items-center gap-2 mb-1.5">
          <div className="text-[10px] font-mono font-medium uppercase tracking-[0.2em] text-ink-muted">
            Ready-to-run curl (bash / Git Bash / WSL)
          </div>
          <button type="button" onClick={() => void handleCopyCurl()} className="pg-btn-primary px-2.5 py-1 text-xs">
            Copy curl
          </button>
        </div>
        <pre className="text-xs overflow-x-auto text-ink whitespace-pre-wrap break-all bg-surface-0 rounded-lg p-3 border border-line font-mono">
          {curlCommand}
        </pre>
        <p className="text-xs text-ink-muted mt-2 leading-relaxed">
          On Windows PowerShell, prefer <span className="font-mono text-aegean/80">Copy JSON</span> and use{" "}
          <span className="font-mono text-aegean/80">Invoke-RestMethod</span>, or run curl from Git Bash.
        </p>
      </div>
    </section>
  )
}
