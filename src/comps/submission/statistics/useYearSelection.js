import { useMemo, useState } from "react"
import _ from "lodash"

export function useYearSelection({ rows, pinnedYearCount = 3 }) {
    const years = useMemo(() => _.uniq(rows.map(d => d.year)).sort((a, b) => a - b), [rows])
    const pinnedYears = useMemo(() => _.takeRight(years, pinnedYearCount), [years, pinnedYearCount])
    const [extraYears, setExtraYears] = useState([])
    const [hiddenPinnedYears, setHiddenPinnedYears] = useState([])

    const visibleYears = years.filter(y => pinnedYears.includes(y) || extraYears.includes(y))
    const shownYears = visibleYears.filter(y => !hiddenPinnedYears.includes(y))
    const visibleRows = rows.filter(d => shownYears.includes(d.year))
    const remainingYears = years.filter(y => !visibleYears.includes(y))

    const togglePinnedYear = (year) => {
        const isShown = !hiddenPinnedYears.includes(year)
        setHiddenPinnedYears(isShown ? _.union(hiddenPinnedYears, [year]) : hiddenPinnedYears.filter(y => y !== year))
    }

    const removeExtraYear = (year) => {
        setExtraYears(extraYears.filter(y => y !== year))
    }

    const addExtraYear = (year) => {
        setExtraYears(_.union(extraYears, [year]))
    }

    return {
        pinnedYears,
        hiddenPinnedYears,
        visibleYears,
        shownYears,
        visibleRows,
        remainingYears,
        togglePinnedYear,
        removeExtraYear,
        addExtraYear
    }
}
