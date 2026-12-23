import _ from "lodash"
import { useEffect, useMemo, useRef, useState } from "react"
import { Button, Menu, MenuItem, Popover } from "@blueprintjs/core"
import { GroupedYearComparisonChart } from "@mitocube/viz/src/charts/yearcomparison"
import { OptionButton } from "@/comps/core/base/buttons/OptionButton"
import { DownloadSvgButton } from "@/comps/core/base/buttons/DownloadSvgButton"
import { arrayObjectsToString, downloadTxtFile } from "@/services/downloads/txt"
import { StatisticsFeedback } from "./StatisticsFeedback"
import { useYearSelection } from "./useYearSelection"

/**
 * Shared shell for year-comparison statistics. Expects rows of the form
 * { group, label, year, value } and renders a grouped bar chart where years
 * are encoded by opacity and groups by color.
 */
export function YearComparisonSection({
    title,
    description,
    data,
    isSuccess,
    isLoading,
    isError,
    error,
    yaxisLabel = "Count",
    xaxisLabel = undefined,
    controls = null,
    svgID = "year-comparison-chart"
}) {
    const rows = _.isArray(data) ? data : []
    const groups = useMemo(() => _.uniq(rows.map(d => d.group)), [rows])
    const {
        pinnedYears,
        hiddenPinnedYears,
        visibleYears,
        shownYears,
        visibleRows,
        remainingYears,
        togglePinnedYear,
        removeExtraYear,
        addExtraYear
    } = useYearSelection({ rows })
    const [showAllGroups, setShowAllGroups] = useState(false)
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

    const visibleGroups = _.uniq(visibleRows.map(d => d.group))

    return <div className="bg--white div--round padding--medium margin-top--medium">
        <div className="flex justify-between center-items flex--wrap gap--default">
            <h4 className="margin--none-reset">{title}</h4>
            {controls}
        </div>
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
                 <button 
                    className="basic-button--small"
                    onClick={() => downloadTxtFile(arrayObjectsToString({ array: rows }), `${svgID}_all_years`)}
                >
                    Download
                </button>
                <DownloadSvgButton chartRef={chartAreaRef} fileName={`${svgID}.svg`} />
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
                {visibleGroups.length > 1 ? <OptionButton
                    isSelected={showAllGroups}
                    onClick={() => setShowAllGroups(!showAllGroups)}
                >
                    {showAllGroups ? "Top groups" : "All groups"}
                </OptionButton> : null}
            </div>
            <div className="width--full" ref={chartAreaRef}>
                <GroupedYearComparisonChart
                    data={visibleRows}
                    years={shownYears}
                    groups={visibleGroups}
                    colorGroups={groups}
                    width={chartAreaWidth || 640}
                    maxGroups={showAllGroups ? null : "auto"}
                    yaxisLabel={yaxisLabel}
                    xaxisLabel={xaxisLabel}
                    svgID={svgID}
                />
            </div>
        </div> : null}
    </div>
}
