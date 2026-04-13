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
    <section className="rounded-lg border border-slate-700 bg-slate-950/50 p-4 space-y-4" aria-labelledby={anchorId}>
      <div>
        <h2 id={anchorId} className="text-base font-semibold text-slate-100">
          {title}
        </h2>
        <p className="text-sm text-slate-400 mt-1">{purpose}</p>
      </div>

      <div>
        <div className="text-xs font-medium uppercase tracking-wide text-slate-500 mb-1">Method &amp; path</div>
        <code className="text-sm text-emerald-300">{methodAndPath}</code>
      </div>

      <div>
        <div className="flex justify-between items-center gap-2 mb-1">
          <div className="text-xs font-medium uppercase tracking-wide text-slate-500">Full URL</div>
          <button
            type="button"
            onClick={() => void handleCopyUrl()}
            className="text-xs px-2 py-1 rounded bg-slate-700 hover:bg-slate-600 text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
          >
            Copy URL
          </button>
        </div>
        <pre className="text-xs overflow-x-auto text-slate-300 whitespace-pre-wrap break-all bg-slate-900/80 rounded p-2 border border-slate-800">
          {fullUrl}
        </pre>
      </div>

      <div>
        <div className="text-xs font-medium uppercase tracking-wide text-slate-500 mb-2">Headers (required)</div>
        <ul className="text-sm text-slate-300 space-y-1 font-mono text-xs">
          <li>
            <span className="text-slate-500">Authorization:</span> Bearer &lt;your endpoint token&gt;
          </li>
          <li>
            <span className="text-slate-500">Content-Type:</span> application/json
          </li>
        </ul>
      </div>

      <div>
        <div className="text-xs font-medium uppercase tracking-wide text-slate-500 mb-2">JSON body fields</div>
        <div className="overflow-x-auto rounded border border-slate-800">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="border-b border-slate-800 bg-slate-900/60 text-slate-400">
                <th className="px-3 py-2 font-medium">Field</th>
                <th className="px-3 py-2 font-medium">Type</th>
                <th className="px-3 py-2 font-medium">Description</th>
              </tr>
            </thead>
            <tbody className="text-slate-300">
              {fieldRows.map((row) => (
                <tr key={row.field} className="border-b border-slate-800/80 last:border-0">
                  <td className="px-3 py-2 font-mono text-emerald-200/90">{row.field}</td>
                  <td className="px-3 py-2 font-mono text-slate-400">{row.type}</td>
                  <td className="px-3 py-2">{row.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div>
        <div className="flex justify-between items-center gap-2 mb-1">
          <div className="text-xs font-medium uppercase tracking-wide text-slate-500">Example JSON body</div>
          <button
            type="button"
            onClick={() => void handleCopyJson()}
            className="text-xs px-2 py-1 rounded bg-emerald-600/80 hover:bg-emerald-500 text-white focus:outline-none focus:ring-2 focus:ring-emerald-400"
          >
            Copy JSON
          </button>
        </div>
        <pre className="text-xs overflow-x-auto text-slate-200 whitespace-pre-wrap bg-slate-900/80 rounded p-3 border border-slate-800 max-h-56 overflow-y-auto">
          {exampleJson}
        </pre>
      </div>

      <div>
        <div className="flex justify-between items-center gap-2 mb-1">
          <div className="text-xs font-medium uppercase tracking-wide text-slate-500">Ready-to-run curl (bash / Git Bash / WSL)</div>
          <button
            type="button"
            onClick={() => void handleCopyCurl()}
            className="text-xs px-2 py-1 rounded bg-emerald-600/80 hover:bg-emerald-500 text-white focus:outline-none focus:ring-2 focus:ring-emerald-400"
          >
            Copy curl
          </button>
        </div>
        <pre className="text-xs overflow-x-auto text-slate-200 whitespace-pre-wrap break-all bg-slate-900/80 rounded p-3 border border-slate-800">
          {curlCommand}
        </pre>
        <p className="text-xs text-slate-500 mt-2">
          On Windows PowerShell, prefer <span className="font-mono text-slate-400">Copy JSON</span> and use{' '}
          <span className="font-mono text-slate-400">Invoke-RestMethod</span>, or run the curl from Git Bash.
        </p>
      </div>
    </section>
  )
}
