import _ from "lodash"
import { useEffect, useRef, useState } from "react"
import { Menu, MenuItem, Popover } from "@blueprintjs/core"
import viz from "@mitocube/viz"
import { OptionButton } from "@/comps/core/base/buttons/OptionButton"
import { DownloadSvgButton } from "@/comps/core/base/buttons/DownloadSvgButton"
import { StatisticsFeedback } from "./StatisticsFeedback"
import { useYearSelection } from "./useYearSelection"

/**
 * Shared shell for per-year boxplot statistics. Expects quantile rows of the
 * form { year, min, q25, median, q75, max, N }, one box per year, laid out
 * side by side (no overlap) on a shared y scale. The last years (up to
 * pinnedYearCount) remain as toggle chips and are on by default.
 */
export function PerYearBoxplotSection({
    title,
    description,
    data,
    isSuccess,
    isLoading,
    isError,
    error,
    yaxisLabel,
    medianSuffix = "",
    svgHeight = 260,
    pinnedYearCount = 3
}) {
    const rows = _.isArray(data) ? data : []
    const {
        pinnedYears,
        hiddenPinnedYears,
        visibleYears,
        visibleRows,
        remainingYears,
        togglePinnedYear,
        removeExtraYear,
        addExtraYear
    } = useYearSelection({ rows, pinnedYearCount })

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
    }, [isSuccess, rows.length])

    return <div className="bg--white div--round padding--medium margin-top--medium">
        <h4 className="margin--none-reset">{title}</h4>
        {description ? <p style={{ color: "#888", fontSize: "0.8rem", marginBottom: "0.5rem" }}>{description}</p> : null}
        <StatisticsFeedback
            isError={isError}
            error={error}
            isLoading={isLoading}
            isSuccess={isSuccess}
            hasData={rows.length > 0}
        />
        {isSuccess && rows.length > 0 ? <div className="flex flex-column">
            <div className="flex" style={{ gap: "0.3rem", margin: "0.3rem 0" }}>
                <span style={{ fontSize: "0.75rem", color: "#888", alignSelf: "center" }}>Years:</span>
                {visibleYears.map(year => {
                    const isPinned = pinnedYears.includes(year)
                    if (isPinned) {
                        const isShown = !hiddenPinnedYears.includes(year)
                        return <button
                            key={year}
                            className="basic-button--small"
                            style={{ backgroundColor: isShown ? undefined : "#f9f9f9", opacity: isShown ? undefined : 0.5 }}
                            onClick={() => togglePinnedYear(year)}
                        >
                            {year}
                        </button>
                    }
                    return <OptionButton
                        key={year}
                        isSelected={true}
                        onClick={() => removeExtraYear(year)}
                    >
                        {year}
                    </OptionButton>
                })}
                {remainingYears.length > 0 ? <Popover
                    placement="bottom"
                    content={<Menu>
                        {remainingYears.map(year => <MenuItem
                            key={year}
                            text={year}
                            onClick={() => addExtraYear(year)}
                        />)}
                    </Menu>}
                >
                    <OptionButton isSelected={false}>More years…</OptionButton>
                </Popover> : null}
                <DownloadSvgButton chartRef={chartAreaRef} fileName={`${title.replace(/\s+/g, "_").toLowerCase()}.svg`} />
            </div>
            <div className="width--full" ref={chartAreaRef}>
                <viz.charts.minimal.MinimalBoxplots
                    qs={visibleRows}
                    width={chartAreaWidth || 640}
                    height={svgHeight}
                    spaceBetween={40}
                    showMedian={true}
                    medianSuffix={medianSuffix}
                    yaxisLabel={yaxisLabel}
                />
            </div>
        </div> : null}
    </div>
}
