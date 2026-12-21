import _ from "lodash"
import { api } from "@/api"
import { downloadMarkdownFile } from "@/services/downloads/md"
import { downloadHtmlFile } from "@/services/downloads/html"
import { formatExecutionTime } from "@/comps/modularprocedures/Shared"

const escapeHtml = (value) => _.escape(_.toString(value ?? ""))

// the per-well values (metrics) of one side flattened into report rows
const metricRows = (wells) => _.flatten((wells || []).map((well) =>
    (well.metrics || []).map((metric) => ({
        position: well.position, trait_tag: metric.trait_tag, value: metric.value,
    })))).sort((a, b) => String(a.position).localeCompare(String(b.position), undefined, { numeric: true }))

/**
 * @description Builds the Markdown report of a modular procedure execution: the module
 * description, the execution state and its history, the input and output plates with the
 * placed samples, the transfer map, the per-well values and the parameters per output well.
 * @param {Object} execution - The procedure execution (ProcedureExecutionModel shape).
 * @param {Object} procedure - The modular procedure (ModularProcedureBaseModel shape).
 * @param {Object[]} states - The execution state history [{state, created_at, user_tag}].
 * @returns {String} The Markdown content.
 */
export function buildExecutionReportMarkdown(execution, procedure, states) {
    const lines = []
    lines.push(`# Execution report: ${procedure?.title || execution?.procedure_tag || ""}`)
    lines.push("")
    lines.push(`Execution: **${execution?.tag ?? ""}** · Module: **${execution?.procedure_tag ?? ""}**`
        + (_.isNumber(procedure?.version) ? ` (v${procedure.version})` : "")
        + ` · Status: **${execution?.status ?? ""}** · Created: ${formatExecutionTime(execution?.created_at)}`
        + (_.isNumber(execution?.finished_at) ? ` · Finished: ${formatExecutionTime(execution.finished_at)}` : ""))
    lines.push("")

    lines.push("## Module")
    lines.push("")
    lines.push(`${procedure?.description ?? ""}`)
    lines.push("")
    const moduleFacts = [
        procedure?.input_plate_format ? `input plate format: ${procedure.input_plate_format}` : null,
        procedure?.input_plate_type ? `input plate type: ${procedure.input_plate_type}` : null,
        procedure?.output_plate_format ? `output plate format: ${procedure.output_plate_format}` : null,
        procedure?.output_plate_type ? `output plate type: ${procedure.output_plate_type}` : null,
        procedure?.required_submission_state ? `requires submissions in state ${procedure.required_submission_state}` : null,
        procedure?.success_submission_state ? `success sets submissions to ${procedure.success_submission_state}` : null,
        procedure?.required_sample_state ? `requires samples in state ${procedure.required_sample_state}` : null,
        procedure?.success_sample_state ? `success sets samples to ${procedure.success_sample_state}` : null,
        procedure?.min_output_wells_per_sample > 1 || procedure?.max_output_wells_per_sample ?
            `${procedure.min_output_wells_per_sample || 1}-${procedure.max_output_wells_per_sample || "n"} output wells per sample` : null,
        procedure?.pubmed_ids?.length ? `PubMed: ${procedure.pubmed_ids.join(", ")}` : null,
    ].filter((fact) => fact)
    if (moduleFacts.length > 0) lines.push(moduleFacts.join(" · "), "")

    lines.push("## Execution")
    lines.push("")
    lines.push(`| | |`)
    lines.push(`|---|---|`)
    lines.push(`| Execution | ${execution?.tag ?? ""} |`)
    lines.push(`| State | ${execution?.status ?? ""} |`)
    lines.push(`| Responsible | ${execution?.responsible_user_tag ?? "–"} |`)
    lines.push(`| Created | ${formatExecutionTime(execution?.created_at)} by ${execution?.user_tag ?? "–"} |`)
    if (_.isNumber(execution?.finished_at))
        lines.push(`| Finished | ${formatExecutionTime(execution.finished_at)} by ${execution.finished_by ?? "–"} |`)
    if (_.isString(execution?.finish_comment) && execution.finish_comment.length > 0)
        lines.push(`| Comment | ${execution.finish_comment} |`)
    if (_.isArray(execution?.done_submission_tags) && execution.done_submission_tags.length > 0)
        lines.push(`| Submissions done | ${execution.done_submission_tags.join(", ")} |`)
    lines.push("")

    lines.push(`## Input plate${execution?.input_plate_tag ? ` (${execution.input_plate_tag})` : ""}`)
    lines.push("")
    lines.push("| Well | Samples | Transferred to |")
    lines.push("|---|---|---|")
    const inputWells = (execution?.input_wells || []).slice().sort((a, b) =>
        String(a.position).localeCompare(String(b.position), undefined, { numeric: true }))
    inputWells.forEach((well) => lines.push(
        `| ${well.position} | ${(well.sample_tags || []).join(", ") || "–"} | ${(well.output_positions || []).join(", ") || "–"} |`))
    lines.push("")

    lines.push(`## Output plate${execution?.output_plate_tag ? ` (${execution.output_plate_tag})` : ""}`)
    lines.push("")
    lines.push("| Well | Samples | Parameters (condition applications) |")
    lines.push("|---|---|---|")
    const outputWells = (execution?.output_wells || []).slice().sort((a, b) =>
        String(a.position).localeCompare(String(b.position), undefined, { numeric: true }))
    outputWells.forEach((well) => lines.push(
        `| ${well.position} | ${(well.sample_tags || []).join(", ") || "–"} | ${(well.condition_application_tags || []).join(", ") || "–"} |`))
    lines.push("")

    const inputMetrics = metricRows(execution?.input_wells)
    if (inputMetrics.length > 0) {
        lines.push("## Per-well input values")
        lines.push("")
        lines.push("| Well | Trait | Value |")
        lines.push("|---|---|---|")
        inputMetrics.forEach((metric) => lines.push(`| ${metric.position} | ${metric.trait_tag} | ${metric.value} |`))
        lines.push("")
    }
    const outputMetrics = metricRows(execution?.output_wells)
    if (outputMetrics.length > 0) {
        lines.push("## Per-well output values")
        lines.push("")
        lines.push("| Well | Trait | Value |")
        lines.push("|---|---|---|")
        outputMetrics.forEach((metric) => lines.push(`| ${metric.position} | ${metric.trait_tag} | ${metric.value} |`))
        lines.push("")
    }

    if (_.isArray(states) && states.length > 0) {
        lines.push("## State history")
        lines.push("")
        lines.push("| State | When | By |")
        lines.push("|---|---|---|")
        states.forEach((entry) => lines.push(
            `| ${entry.state} | ${formatExecutionTime(entry.created_at)} | ${entry.user_tag ?? "–"} |`))
        lines.push("")
    }

    lines.push(`_Generated ${new Date().toLocaleString()} · MitoCube modular procedure execution report_`)
    return lines.join("\n")
}

const reportHtmlTable = (headers, rows) => `
    <table>
        <thead><tr>${headers.map((header) => `<th>${escapeHtml(header)}</th>`).join("")}</tr></thead>
        <tbody>${rows.map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join("")}</tr>`).join("")}</tbody>
    </table>`

const buildExecutionReportHtml = (execution, procedure, states) => {
    const meta = `Execution <strong>${escapeHtml(execution?.tag)}</strong> · Module <strong>${escapeHtml(execution?.procedure_tag)}</strong>`
        + (_.isNumber(procedure?.version) ? ` (v${procedure.version})` : "")
        + ` · State <strong>${escapeHtml(execution?.status)}</strong>`
        + ` · Created ${formatExecutionTime(execution?.created_at)}`
        + (_.isNumber(execution?.finished_at) ? ` · Finished ${formatExecutionTime(execution.finished_at)}` : "")
    const section = (title, body) => `<h2>${escapeHtml(title)}</h2>${body}`
    const inputWells = (execution?.input_wells || []).slice().sort((a, b) =>
        String(a.position).localeCompare(String(b.position), undefined, { numeric: true }))
    const outputWells = (execution?.output_wells || []).slice().sort((a, b) =>
        String(a.position).localeCompare(String(b.position), undefined, { numeric: true }))
    return `
        <p class="meta">${meta}</p>
        ${section(`Input plate${execution?.input_plate_tag ? ` (${escapeHtml(execution.input_plate_tag)})` : ""}`, reportHtmlTable(
            ["Well", "Samples", "Transferred to"],
            inputWells.map((well) => [well.position, (well.sample_tags || []).join(", ") || "–", (well.output_positions || []).join(", ") || "–"])))}
        ${section(`Output plate${execution?.output_plate_tag ? ` (${escapeHtml(execution.output_plate_tag)})` : ""}`, reportHtmlTable(
            ["Well", "Samples", "Parameters (condition applications)"],
            outputWells.map((well) => [well.position, (well.sample_tags || []).join(", ") || "–", (well.condition_application_tags || []).join(", ") || "–"])))}
        ${metricRows(execution?.input_wells).length > 0 ? section("Per-well input values", reportHtmlTable(
            ["Well", "Trait", "Value"], metricRows(execution?.input_wells).map((m) => [m.position, m.trait_tag, m.value]))) : ""}
        ${metricRows(execution?.output_wells).length > 0 ? section("Per-well output values", reportHtmlTable(
            ["Well", "Trait", "Value"], metricRows(execution?.output_wells).map((m) => [m.position, m.trait_tag, m.value]))) : ""}
        ${(_.isArray(states) && states.length > 0) ? section("State history", reportHtmlTable(
            ["State", "When", "By"],
            states.map((entry) => [entry.state, formatExecutionTime(entry.created_at), entry.user_tag ?? "–"]))) : ""}`
}

/**
 * @description Builds the standalone HTML document of the execution report: the same document
 * the print preview shows, also downloadable as a single .html file.
 * @param {Object} execution - The procedure execution (ProcedureExecutionModel shape).
 * @param {Object} procedure - The modular procedure (ModularProcedureBaseModel shape).
 * @param {Object[]} states - The execution state history [{state, created_at, user_tag}].
 * @returns {String} The HTML document.
 */
export function buildExecutionReportHtmlDocument(execution, procedure, states) {
    return `<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8" />
    <title>Execution ${escapeHtml(execution?.tag)}</title>
    <style>
        body { font-family: Helvetica, Arial, sans-serif; color: #222; margin: 1.5rem; line-height: 1.45; }
        h1 { font-size: 1.4rem; }
        h2 { font-size: 1.15rem; margin-top: 1.4rem; }
        table { border-collapse: collapse; margin: 0.75rem 0; }
        th, td { border: 1px solid #999; padding: 0.3rem 0.5rem; font-size: 0.85rem; text-align: left; }
        th { background: #f2f2f2; }
        .meta { color: #555; font-size: 0.8rem; margin-bottom: 1rem; }
        @media print { body { margin: 0.5in; } }
    </style>
</head>
<body>
    <h1>Execution report: ${escapeHtml(procedure?.title || execution?.procedure_tag)}</h1>
    ${buildExecutionReportHtml(execution, procedure, states)}
</body>
</html>`
}

/**
 * @description Buttons to print the execution report (the browser print dialog can also save
 * it as a PDF), to download it as a standalone .html file and as a .md file — aligned with
 * the print and Markdown download of the protocols (ProtocolPrintButtons).
 * @param {Object} execution - The procedure execution (ProcedureExecutionModel shape).
 * @param {Object} procedure - The modular procedure (ModularProcedureBaseModel shape).
 * @returns {JSX.Element}
 */
export function ExecutionReportButtons({ execution, procedure }) {
    const { data: states } = api.modularProcedures.execute.useGetModularProcedureExecutionStates(
        { tag: execution?.tag }, { enabled: _.isString(execution?.tag) })
    // the procedure is passed in where it is already loaded (setup page) and fetched here otherwise
    const { data: fetchedProcedure } = api.modularProcedures.query.useGetModularProcedureByTag(
        { tag: execution?.procedure_tag }, { enabled: !_.isObject(procedure) && _.isString(execution?.procedure_tag) })
    const reportProcedure = _.isObject(procedure) ? procedure : fetchedProcedure

    const handlePrint = () => {
        const win = window.open("", "_blank", "width=900,height=800")
        if (!win) return
        win.document.open()
        win.document.write(buildExecutionReportHtmlDocument(execution, reportProcedure, states || []))
        win.document.close()
        win.focus()
        setTimeout(() => { try { win.print() } catch (e) { /* window closed by the user */ } }, 300)
    }

    const handleDownloadHtml = () => {
        downloadHtmlFile(buildExecutionReportHtmlDocument(execution, reportProcedure, states || []),
            `execution_${execution?.tag || "report"}.html`)
    }

    const handleDownloadMarkdown = () => {
        const markdown = buildExecutionReportMarkdown(execution, reportProcedure, states || [])
        downloadMarkdownFile(markdown, `execution_${execution?.tag || "report"}.md`)
    }

    return <>
        <button className="basic-button basic-button--small"
            title="Print the execution report; the browser print dialog can also save it as a PDF"
            onClick={handlePrint}>Print / Save as PDF</button>
        <button className="basic-button basic-button--small"
            title="Download the execution report as a standalone HTML file"
            onClick={handleDownloadHtml}>Download (.html)</button>
        <button className="basic-button basic-button--small"
            title="Download the execution report as a Markdown file"
            onClick={handleDownloadMarkdown}>Download (.md)</button>
    </>
}
