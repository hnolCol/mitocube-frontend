import {api} from "@/api"
import { Loading } from "@/comps/core/base/states/Loading"
import viz from "@mitocube/viz"
import _ from "lodash"
import { useMemo } from "react"

function ConditionApplicationText({ tag }) {
    const { data: caText } = api.condition_applications.useGetConditionApplicationText({ tag }, { enabled: _.isString(tag) && tag.length > 0, staleTime: Infinity })
    return <span>{_.isString(caText) && caText.length > 0 ? caText : tag}</span>
}

function DistributionLegend({ items }) {
    return <div className="flex flex-wrap align-center" style={{ gap: "0.25rem 1rem" }}>
        {items.map((item) => <span key={item.color} className="flex align-center" style={{ gap: "0.35rem" }}>
            <span style={{ width: 12, height: 12, backgroundColor: item.color, border: "1px solid #888888", display: "inline-block" }} />
            {item.ca_tags.length > 0 ? item.ca_tags.map((ca_tag, i) => <span key={ca_tag} className="flex align-center" style={{ gap: "0.2rem" }}>
                {i > 0 ? <span>,</span> : null}
                <ConditionApplicationText tag={ca_tag} />
            </span>) : <span>no condition applications</span>}
        </span>)}
    </div>
}

export function QuantificationDistribution({ submission_tag, quantification_type = "protein_groups", height = 500, margins = { left: 80, right: 5, bottom: 200, top: 15}, hoveredSample, setHoveredSample }) {

    const { data, isLoading, isSuccess, isError, error } = api.submissions.quantifications.useGetSubmissionSampleQuantification({ tag: submission_tag, quantification_type }, { staleTime: Infinity })
    const { data: sampleCAs } = api.submissions.condition_applications.useGetSubmissionSampleConditionApplications({ tag: submission_tag }, { staleTime: Infinity, enabled: _.isString(submission_tag) && submission_tag.length > 0 })

    const legendItems = useMemo(() => {
        if (!_.isArray(data)) return []
        const sampleTagByColor = new Map()
        for (const di of data) {
            if (!sampleTagByColor.has(di[2])) sampleTagByColor.set(di[2], di[0])
        }
        return _.map(Array.from(sampleTagByColor), ([color, sample_tag]) => {
            const caRecord = _.find(sampleCAs, (ca) => _.isPlainObject(ca) && ca.tag === sample_tag)
            const ca_tags = _.uniq(_.flatMap(_.values(_.omit(caRecord, "tag"))))
            return { color, sample_tag, ca_tags }
        })
    }, [data, sampleCAs])

    const highlightIndex = useMemo(() => {
        if (!_.isString(hoveredSample) || !_.isArray(data)) return undefined
        const idx = _.findIndex(data, (di) => di[0] === hoveredSample)
        return idx >= 0 ? idx : undefined
    }, [hoveredSample, data])

    return <div className="flex flex-column" style={{gap : "0.2rem"}}>
        <h3>Quantification Distribution</h3>
        <span>All samples should have similar distributions. In case of significant deviations, further investigation is recommended. Admins and curators can exclude samples from statistical analysis.</span>
        {isLoading && <Loading />}
        {legendItems.length > 0 ? <DistributionLegend items={legendItems} /> : null}
        {_.isArray(data) && <div style={{ backgroundColor: "#ffffff", border: "1px solid #dddddd", borderRadius: "4px", padding: "0.5rem", width: "fit-content" }}>
            <viz.charts.minimal.MinimalBoxplots qs={data.map(di => di[1])}
            fill={data.map(di => di[2])}
            margins={margins} boxWidth={20} spaceBetween={5} yaxisLabel="log2 LFQ intensity" width={25 * data.length + 100} height={height}
            showMedian={false} indicateN={false} verticalLineAtZero={false} xtickLabels={data.map(di => di[0])}
            background="#ffffff"
            highlightIndex={highlightIndex}
            onBoxMouseEnter={_.isFunction(setHoveredSample) ? (i) => setHoveredSample(data[i][0]) : undefined}
                onBoxMouseLeave={_.isFunction(setHoveredSample) ? () => setHoveredSample(null) : undefined} />
            
        </div>}
    </div>
}
