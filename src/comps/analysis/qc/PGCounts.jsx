import { api } from "@/api";
import LineChart from "../../core/charts/linechart"
import _ from "lodash"
import { Loading } from "../../core/base/states/Loading"
import { useEffect, useState } from "react"
export function SamplePGCounts({ tag, hoveredSample, setHoveredSample }) { 
    const [plotData, setPlotData] = useState([])
    const {data : pgCount} = api.submissions.counts.useGetSubmissionProteinGroupCount({ tag }, {staleTime : Infinity, enabled : _.isString(tag) && tag.length > 0})
    const { data : samplePGCounts, isSuccess, isLoading } = api.submissions.counts.useGetSubmissionSampleProteinGroupCount({ tag }, {staleTime : Infinity, enabled : _.isString(tag) && tag.length > 0})


    useEffect(() => { 

        if (isSuccess && _.isArray(samplePGCounts) && samplePGCounts.length > 0 && _.isNumber(pgCount)) {
            const updatedData = samplePGCounts.map((counts, idx) => {
                return { ...counts, idx: idx, "Coverage (%)" : _.round((counts.count / pgCount) * 100, 2) }
            })
            setPlotData(updatedData)
        }

    }, [tag, isSuccess, _.isArray(samplePGCounts), _.isNumber(pgCount), pgCount])

    if (isLoading) return <Loading />

    if (isSuccess && samplePGCounts.length === 0) {
        return <div>No sample protein group counts found</div>
    }

    return (
        
        <div>
            {_.isArray(plotData) && plotData.length > 0 ? <LineChart
                data={plotData}
                xaxisName="idx"
                yaxisNames={["count"]}
                tooltipCircleNames={["count","Coverage (%)","tag","idx"]}
                yaxisStartsAtZero={true}
                isHighlighted={_.isString(hoveredSample) ? (point) => point.tag === hoveredSample : undefined}
                onPointMouseEnter={_.isFunction(setHoveredSample) ? (point) => setHoveredSample(point.tag) : undefined}
                onPointMouseLeave={_.isFunction(setHoveredSample) ? () => setHoveredSample(null) : undefined} /> : null}
        </div>
    )
}
