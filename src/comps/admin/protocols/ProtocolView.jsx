import Markdown from "react-markdown";
import { useEffect, useRef } from "react";
import { api } from "@/api";
import remarkGfm from 'remark-gfm'
import { Loading } from "@/comps/core/base/states/Loading";
import { APIAxiosError } from "@/comps/core/base/states/APIError";
import _ from "lodash";
import { CreatedAt } from "@/comps/core/metrics/CreatedAt";
import { UserName } from "@/comps/core/metrics/ItemBasics";
import Numeric from "@/comps/core/metrics/Numeric";

export function ProtocolSubmissions({ protocol_tag }) {
    const { data: submission_tags, isLoading, isError, error } = api.protocols.query.useGetSubmissionTagsByProtocolTag({ tag: protocol_tag }, { enabled: _.isString(protocol_tag) })
    if (isLoading) return <Loading />
    if (isError) return <APIAxiosError error={error} />
    return <div className="flex flex-column" style={{gap : "0.5rem"}}>
        <Numeric metric={submission_tags?.length || 0} label="Linked Submissions"/>
    </div>
}


const escapeHtml = (value) => _.escape(_.toString(value ?? ""))

/**
 * @description Buttons to print the rendered protocol (the browser print dialog
 * can also save it as a PDF) and to download the protocol as a .md file.
 * @returns {JSX.Element}
 */
export function ProtocolPrintButtons({ protocol, markdownRef }) {

    const handlePrint = () => {
        const markdownHtml = _.isObject(markdownRef?.current) ? markdownRef.current.innerHTML : ""
        const win = window.open("", "_blank", "width=900,height=800")
        if (!win) return
        win.document.open()
        win.document.write(`<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8" />
    <title>Protocol ${escapeHtml(protocol?.title)}</title>
    <style>
        body { font-family: Helvetica, Arial, sans-serif; color: #222; margin: 1.5rem; line-height: 1.45; }
        h1 { font-size: 1.4rem; }
        h2 { font-size: 1.15rem; margin-top: 1.4rem; }
        h3 { font-size: 1rem; }
        table { border-collapse: collapse; margin: 0.75rem 0; }
        th, td { border: 1px solid #999; padding: 0.3rem 0.5rem; font-size: 0.85rem; text-align: left; }
        th { background: #f2f2f2; }
        code { background: #f4f4f4; padding: 0.1rem 0.25rem; border-radius: 3px; font-size: 0.85em; }
        pre { background: #f4f4f4; padding: 0.75rem; border-radius: 4px; overflow-x: auto; }
        blockquote { border-left: 3px solid #bbb; margin-left: 0; padding-left: 0.75rem; color: #555; }
        img { max-width: 100%; }
        .meta { color: #555; font-size: 0.8rem; margin-bottom: 1rem; }
        @media print { body { margin: 0.5in; } }
    </style>
</head>
<body>
    <h1>Protocol: ${escapeHtml(protocol?.title)}</h1>
    <div class="meta">MitoCube protocol · Printed: ${new Date().toLocaleString()}</div>
    ${markdownHtml || "<p>No description available.</p>"}
</body>
</html>`)
        win.document.close()
        win.focus()
        setTimeout(() => { try { win.print() } catch (e) { /* window closed by the user */ } }, 300)
    }

    const handleDownloadMarkdown = () => {
        const markdown = `# ${protocol?.title ?? ""}\n\n${protocol?.text ?? ""}`
        const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" })
        const url = URL.createObjectURL(blob)
        const link = document.createElement("a")
        link.href = url
        link.download = `${_.kebabCase(_.toString(protocol?.title || "protocol"))}.md`
        document.body.appendChild(link)
        link.click()
        document.body.removeChild(link)
        URL.revokeObjectURL(url)
    }

    return (
        <div className="flex gap--small" style={{ marginBottom: "1rem" }}>
            <button className="basic-button" title="Print this protocol; the browser print dialog can also save it as a PDF" onClick={handlePrint}>
                Print / Save as PDF
            </button>
            <button className="basic-button" title="Download this protocol as a Markdown file" onClick={handleDownloadMarkdown}>
                Download (.md)
            </button>
        </div>
    )
}

export function ProtocolView({ protocol_tag, handleEdit, updateTrigger, user_tag, userRole }) { 

    const markdownRef = useRef(null)
    const { data: protocol, isLoading, isError, error, isSuccess, refetch } = api.protocols.query.useGetProtocolByTag({ tag: protocol_tag }, { enabled: _.isString(protocol_tag) })
    useEffect(() => { if (_.isNumber(updateTrigger)) refetch() }, [updateTrigger])
    
    // backend enforced on PATCH /api/protocols/{tag}: curators may edit every protocol, others only their own
    const canEdit = _.isFunction(handleEdit) && (_.toNumber(userRole) >= 3 || protocol?.user_tag === user_tag)
    
    const isModified = protocol?.modified_at !== null && protocol?.modified_at !== protocol?.created_at && protocol?.modified_user_tags?.length > 0
    if (isLoading) return <Loading /> 
    if (isError) return <APIAxiosError error={error} />
    return (<div style={{ height: "95vh", overflowY: "scroll", padding: "2rem" }}>
        <div>
        <div className="flex gap--tiny">
            <span>Created at: </span><CreatedAt createdat={protocol?.created_at } /> <span>by</span><UserName tag={protocol?.user_tag} /></div>
        {isModified ?
            <div className="flex gap--tiny">
                <span>Last modified at: </span><CreatedAt createdat={protocol?.modified_at } />
                <span>by</span>
                <div className="flex">{protocol?.modified_user_tags.map(modified_user_tag => <UserName key={modified_user_tag} tag={modified_user_tag} />)}</div>
                </div> : null}
        </div>
        <div className="flex flex-column" style={{marginTop : "1rem", marginBottom : "1rem"}}>
            <ProtocolSubmissions protocol_tag={protocol_tag} />
        </div>
        {canEdit ? <button className="basic-button basic-button--highlighted" onClick={() => { handleEdit() }}>Edit Protocol</button> : null}
        <div className="flex gap--small" style={{ marginTop: "1rem" }}>
            <ProtocolPrintButtons protocol={protocol} markdownRef={markdownRef} />
        </div>
        <div ref={markdownRef}>
            <Markdown remarkPlugins={[remarkGfm]}>{"# " + protocol?.title + "\n\n" + protocol?.text || "No description available."}</Markdown>
        </div>
    </div>)
}