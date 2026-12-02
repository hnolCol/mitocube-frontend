import { useEffect, useMemo, useRef, useState } from "react"
import PropTypes from "prop-types"
import _ from "lodash"
import viz from "@mitocube/viz"
import { Card, Spinner, Callout } from "@blueprintjs/core"
import { api } from "@/api"
import { usePrefetchSampleStateTexts } from "@/api/orchestrated/states"
import { titleFormat } from "@/services/format/string"

const AlluvialFlowChart = viz.charts.flows.AlluvialFlowChart
const ARRIVAL_LABEL = "Arrival"
const ARRIVAL_COLOR = "#9e9e9e"
const CHART_HEIGHT = 420

/**
 * Facility-wide processing flow diagram (Sankey) of the sample processing states,
 * built on the generic AlluvialFlowChart of @mitocube/viz. This component only
 * prepares the sample-processing data (nodes in prep order, links from the
 * aggregated transitions) and the labels/tooltip; the layout is done by the chart:
 * - one column per processing state (in prep order) plus a virtual "Arrival" node
 *   as the leftmost source (the first recorded state of every sample),
 * - one ribbon per state transition, its width proportional to the number of samples
 *   that made the transition (backward ribbons e.g. from a re-digest are loops back),
 * - the median time the samples spent in the source state is labeled on wide ribbons
 *   and shown with min/max on hover.
 * @returns {JSX.Element} The processing flow diagram.
 */
export function ProcessingStateSankey() {

    const { data, isLoading, isError, error } = api.samples.processingStates.useGetSampleProcessingFlows({}, { staleTime: 0 })

    const links = useMemo(() => (_.isArray(data?.links) ? data.links : [])
        .map((link) => ({
            ...link,
            from_state_tag: _.isNull(link.from_state_tag) ? "arrival" : _.toNumber(link.from_state_tag),
            to_state_tag: _.toNumber(link.to_state_tag)
        }))
        .filter((link) => _.isFinite(link.samples) && link.samples > 0), [data])

    const state_tags = useMemo(() => _.uniq(_.flatMap(links, (link) => [link.from_state_tag, link.to_state_tag]))
        .filter((tag) => tag !== "arrival")
        .sort((a, b) => a - b), [links])
    const { isReady, nameOf, colorOf } = usePrefetchSampleStateTexts(state_tags)

    const [chartAreaWidth, setChartAreaWidth] = useState(null)
    const chartAreaRef = useRef(null)

    useEffect(() => {
        const el = chartAreaRef.current
        if (!el || typeof ResizeObserver === "undefined") return
        const update = () => setChartAreaWidth(el.clientWidth)
        update()
        const observer = new ResizeObserver(update)
        observer.observe(el)
        return () => observer.disconnect()
    }, [])

    const chartWidth = Math.max(chartAreaWidth || 900, 600)

    const labelOf = (key) => key === "arrival" ? ARRIVAL_LABEL : titleFormat(nameOf(key) || `State ${key}`)
    const colorOfNode = (key) => key === "arrival" ? ARRIVAL_COLOR : colorOf(key)

    // chart nodes in column order: the virtual arrival node first, then the states in
    // prep order (only states that actually occur in the flows)
    const chartNodes = useMemo(() => {
        const totals = {}
        links.forEach((link) => {
            totals[link.to_state_tag] = (totals[link.to_state_tag] || 0) + link.samples
            totals[link.from_state_tag] = (totals[link.from_state_tag] || 0) + link.samples
        })
        return ["arrival", ...state_tags].map((key) => ({
            key,
            label: labelOf(key),
            sublabel: _.isFinite(totals[key]) ? `${totals[key]} sample${totals[key] === 1 ? "" : "s"}` : undefined,
            color: colorOfNode(key)
        }))
    }, [links, state_tags, isReady])

    // chart links: transition ribbons (colored by the target state, labeled with the
    // sample count and median dwell time) and dashed arrival ribbons
    const chartLinks = useMemo(() => links.map((link) => {
        const isArrival = link.from_state_tag === "arrival"
        return {
            from: link.from_state_tag,
            to: link.to_state_tag,
            value: link.samples,
            color: colorOfNode(link.to_state_tag),
            dashed: isArrival,
            label: !isArrival && _.isNumber(link.median_days) ? `${link.samples}× · ${link.median_days} d` : undefined,
            link
        }
    }), [links, isReady])

    return <div ref={chartAreaRef}>
        <h4>Processing flows (all samples)</h4>
        <p>
            Flow diagram of the sample processing states across all submissions. The ribbon width is the number of
            samples that made the transition, the label is the median time the samples spent in the source state.
            Backward ribbons are re-work (e.g. a re-digest); the dashed leftmost ribbons are the states in which
            the samples arrived at the facility. Hover a ribbon for the exact numbers.
        </p>
        {isLoading ? <Spinner /> : null}
        {isError ? <Callout intent="danger" title="Could not load the processing flows">{_.get(error, "message", "")}</Callout> : null}
        {!isLoading && !isError && links.length === 0 ? (
            <p>No sample processing states recorded yet.</p>
        ) : null}
        {isReady && links.length > 0 ? (
            <Card style={{ padding: "0.5rem" }}>
                <AlluvialFlowChart
                    nodes={chartNodes}
                    links={chartLinks}
                    width={chartWidth}
                    height={CHART_HEIGHT}
                    renderTooltip={({ link }) => {
                        const flow = link.link
                        return <>
                            <div style={{ fontWeight: 600 }}>
                                {labelOf(flow.from_state_tag)} → {labelOf(flow.to_state_tag)}
                            </div>
                            <div>{flow.samples} sample{flow.samples === 1 ? "" : "s"}</div>
                            {_.isNumber(flow.median_days) ? (
                                <div style={{ color: "#666666" }}>
                                    {`median ${flow.median_days} d (${flow.min_days} - ${flow.max_days})`}
                                </div>
                            ) : (
                                <div style={{ color: "#666666" }}>arrival at the facility</div>
                            )}
                        </>
                    }}
                />
            </Card>
        ) : null}
    </div>
}

ProcessingStateSankey.propTypes = {
    userRole: PropTypes.number
}
