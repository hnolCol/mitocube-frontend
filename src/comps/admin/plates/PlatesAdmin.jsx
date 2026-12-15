import { useMemo, useState } from "react"
import { useSearchParams } from "react-router"
import _ from "lodash"
import { api } from "@/api"
import { Alert, Callout, MenuItem } from "@blueprintjs/core"
import { MultiSelect } from "@blueprintjs/select"
import useDebounce from "../../../hooks/useDebounce"
import { PlateColorDot, getPlateColor } from "@/comps/core/plates/PlateColorDot"
import { SubmissionInput } from "@/comps/core/input/api/SubmissionInput"
import { UserInput } from "@/comps/core/input/api/UserInput"
import { SubmissionTitle } from "@/comps/submission/view/SubmissionTitle"
import { CreatedAt } from "../../core/metrics/CreatedAt"
import { AddButton } from "@/comps/core/base/buttons/AddButton"
import { PlateCreateDialog } from "./PlateCreateDialog"
import { PlatePrintButton } from "./PlatePrintButton"

const dash = <span className="text--muted">–</span>

const DAY_MS = 24 * 60 * 60 * 1000

// quick date range presets for the plate search
const QUICK_DATE_FILTERS = [
    { key: "all", text: "All time" },
    { key: "20d", text: "Last 20 days" },
    { key: "1y", text: "Last year" },
    { key: "custom", text: "Custom range" }
]

/**
 * Searchable multi select over the storage attributes/traits that are used by at least one plate,
 * ordered by attribute. Selecting a trait filters the plate search to plates having that trait.
 */
function PlateTraitFilter({ selectedTraitTags = [], onSelect }) {

    const [query, setQuery] = useState("")
    const { data: options } = api.plates.plates.useGetPlateSearchOptions()

    const items = useMemo(() => (_.isArray(options) ? options : [])
        .flatMap(attribute => (attribute.traits || []).map(trait => ({
            trait_tag: trait.tag,
            label: `${attribute.text}: ${trait.text}`
        }))), [options])

    const filteredItems = query.length === 0 ? items : items.filter(item => item.label.toLowerCase().includes(query.toLowerCase()))

    return <MultiSelect
        fill={true}
        items={filteredItems}
        itemsEqual="trait_tag"
        itemRenderer={(item, { handleClick, modifiers }) => (
            <MenuItem
                key={item.trait_tag}
                icon={selectedTraitTags.includes(item.trait_tag) ? "tick" : "blank"}
                text={item.label}
                onClick={handleClick}
                active={modifiers.active}
            />
        )}
        tagRenderer={(item) => item.label}
        selectedItems={items.filter(item => selectedTraitTags.includes(item.trait_tag))}
        onItemSelect={(item) => onSelect(selectedTraitTags.includes(item.trait_tag)
            ? selectedTraitTags.filter(tag => tag !== item.trait_tag)
            : [...selectedTraitTags, item.trait_tag])}
        onRemove={(item) => onSelect(selectedTraitTags.filter(tag => tag !== (item.trait_tag ?? item)))}
        query={query}
        onQueryChange={setQuery}
        resetOnSelect={true}
        popoverProps={{ minimal: true, matchTargetWidth: false }}
        tagInputProps={{
            placeholder: "Filter by attribute ...",
            tagProps: { minimal: true }
        }}
    />
}

// a runlist can be measured with multiple instruments (e.g. LC system + mass spectrometer)
const instrumentsText = (rl) => (rl.instruments || []).map(i => i.text).filter(Boolean).join(" · ") || null

const CURATOR_ROLE = 3 // must match UserRolesEnum.CURATOR in the backend; group curators (2) cannot create or delete plates

/**
 * Admin view to create and list the physical well plates in the lab.
 */
export function PlatesAdmin({ userRole }) {

    const isCurator = _.isFinite(_.toNumber(userRole)) && _.toNumber(userRole) >= CURATOR_ROLE

    const [dialogOpen, setDialogOpen] = useState(false)
    const [alertProps, setAlertProps] = useState({ isOpen: false })
    const [deleteTarget, setDeleteTarget] = useState(null)
    const [warning, setWarning] = useState(null)
    const [submissionTag, setSubmissionTag] = useState(null)
    const [urlSearchParams, setUrlSearchParams] = useSearchParams()
    const focusPlateTag = urlSearchParams.get("plate")

    // plate search state (curators only, the search endpoint is restricted)
    const [searchText, setSearchText] = useState("")
    const [creatorUserTags, setCreatorUserTags] = useState([])
    const [selectedTraitTags, setSelectedTraitTags] = useState([])
    const [quickDate, setQuickDate] = useState("all")
    const [startDate, setStartDate] = useState("")
    const [endDate, setEndDate] = useState("")
    const [limit, setLimit] = useState(50)
    const debouncedSearchText = useDebounce(searchText, 300)

    const { data: plates, isLoading, isError, error, refetch } = api.plates.plates.useGetPlates()

    // created_at range from the quick filters (recomputed only when the filter inputs change)
    const [createdAfter, createdBefore] = useMemo(() => {
        if (quickDate === "20d") return [Date.now() - 20 * DAY_MS, null]
        if (quickDate === "1y") return [Date.now() - 365 * DAY_MS, null]
        if (quickDate === "custom") {
            const after = startDate ? new Date(startDate).getTime() : null
            const before = endDate ? new Date(endDate).getTime() + DAY_MS - 1 : null   // inclusive end of day
            return [after, before]
        }
        return [null, null]
    }, [quickDate, startDate, endDate])

    const searchParams = {
        search: debouncedSearchText.trim() || undefined,
        user_tag: creatorUserTags[0],
        submission_tag: submissionTag || undefined,
        trait_tags: selectedTraitTags.length > 0 ? selectedTraitTags : undefined,
        created_after: createdAfter,
        created_before: createdBefore,
        limit,
        offset: 0
    }

    const { data: searchedPlates, isLoading: searchLoading, isError: searchIsError, error: searchError, refetch: refetchSearch } =
        api.plates.plates.useSearchPlates(searchParams, { enabled: isCurator })

    const hasActiveFilters = !!(searchParams.search || searchParams.user_tag || searchParams.trait_tags
        || createdAfter || createdBefore || submissionTag)

    const { data: platesBySubmission, isLoading: bySubmissionLoading, isError: bySubmissionIsError, error: bySubmissionError } =
        api.plates.plates.useGetPlatesBySubmission({ tag: submissionTag }, { enabled: !isCurator && !!submissionTag })

    // curators search via the q endpoint (which also filters by submission), everyone else via the plain list;
    // a ?plate=<tag> link (e.g. from a runlist) focuses the plate list on that single plate
    const shownPlates = focusPlateTag
        ? (_.isArray(plates) ? plates.filter(p => p.tag === focusPlateTag) : [])
        : isCurator ? searchedPlates : submissionTag ? platesBySubmission : plates
    const shownPlatesLoading = focusPlateTag ? isLoading
        : isCurator ? searchLoading : submissionTag ? bySubmissionLoading : isLoading
    const shownPlatesIsError = focusPlateTag ? isError
        : isCurator ? searchIsError : submissionTag ? bySubmissionIsError : isError
    const shownPlatesError = focusPlateTag ? error
        : isCurator ? searchError : submissionTag ? bySubmissionError : error
    const refetchPlates = isCurator ? refetchSearch : refetch

    const { mutate: deletePlate, isError: deleteIsError, error: deleteError } =
        api.plates.plates.useDeletePlate({ onSuccess: () => refetchPlates() })

    const handleDelete = (plate) => {
        setDeleteTarget(null)
        if (plate.n_used_wells > 0) {
            setWarning(`Plate "${plate.name}" is being used in a runlist and cannot be deleted.`)
            return
        }
        deletePlate({ tag: plate.tag })
    }

    return (
        <div className="div--expand padding--medium flex-column--full-height">
            <div className="flex flex-column margin--medium padding--medium gap--medium-small">
                <h3>Plates</h3>
                {!isCurator ? (
                    <Callout className="margin-bottom--medium" intent="warning" icon="warning-sign">
                        Restricted area : plate management is reserved for curators and admins. You can view the plates, but creating and deleting plates is disabled for your account.
                    </Callout>
                ) : null}
                <p className="font-size--small" style={{ color: "#888" }}>
                    Plates are the physical well plates in the lab in which samples are stored.
                    When creating a runlist, select the plate the samples are on.
                </p>
                <div className="flex">
                    <Alert
                        isOpen={alertProps.isOpen}
                        intent="success"
                        confirmButtonText="OK"
                        onConfirm={() => setAlertProps({ isOpen: false })}
                        onClose={() => setAlertProps({ isOpen: false })}
                    >
                        <p>Plate created successfully.</p>
                    </Alert>
                    <Alert
                        isOpen={deleteTarget !== null}
                        intent="danger"
                        cancelButtonText="Cancel"
                        confirmButtonText="Delete"
                        onConfirm={() => deleteTarget && handleDelete(deleteTarget)}
                        onCancel={() => setDeleteTarget(null)}
                        onClose={() => setDeleteTarget(null)}
                    >
                        <p>Delete plate "{deleteTarget?.name}"? This cannot be undone.</p>
                    </Alert>
                    <PlateCreateDialog
                        isOpen={dialogOpen}
                        onClose={() => setDialogOpen(false)}
                        onCreated={() => {
                            setDialogOpen(false)
                            setAlertProps({ isOpen: true })
                            refetchPlates()
                        }}
                    />
                    <AddButton onSelect={() => setDialogOpen(true)} disabled={!isCurator} />
                </div>
                {isCurator ? (
                    <div className="flex flex-column gap--medium-small margin-bottom--medium">
                        <div className="flex center-items gap--medium" style={{ flexWrap: "wrap" }}>
                            <input
                                className="text-input"
                                type="text"
                                placeholder="Search plates: name, creator, submission, runlist ..."
                                value={searchText}
                                onChange={(e) => setSearchText(e.target.value)}
                                style={{ minWidth: "min(420px, 90vw)" }}
                            />
                            <div style={{ width: "min(420px, 90vw)" }}>
                                <UserInput
                                    label="Creator"
                                    selected_users={creatorUserTags}
                                    onUserSelect={(callbackKey, user_tag) => setCreatorUserTags(prev =>
                                        prev.includes(user_tag) ? prev.filter(tag => tag !== user_tag) : [user_tag])}
                                    showLabel={false}
                                    showIsRequired={false}
                                    matchTargetWidth={false}
                                    placeholder="Find plates by users"
                                />
                            </div>
                        </div>
                        <div className="flex center-items gap--medium" style={{ width: "100%" }}>
                            <PlateTraitFilter
                                selectedTraitTags={selectedTraitTags}
                                onSelect={(trait_tags) => setSelectedTraitTags(trait_tags)}
                            />
                        </div>
                        <div className="flex center-items gap--medium" style={{ flexWrap: "wrap" }}>
                            <span className="font-size--small text--muted">Created:</span>
                            {QUICK_DATE_FILTERS.map(filter => (
                                <button
                                    key={filter.key}
                                    className="basic-button--small"
                                    style={quickDate === filter.key ? { fontWeight: "bold" } : undefined}
                                    onClick={() => setQuickDate(filter.key)}
                                >
                                    {filter.text}
                                </button>
                            ))}
                            {quickDate === "custom" ? (
                                <span className="flex center-items gap--small font-size--small">
                                    <input type="date" value={startDate} max={endDate || undefined} onChange={(e) => setStartDate(e.target.value)} />
                                    <span>→</span>
                                    <input type="date" value={endDate} min={startDate || undefined} onChange={(e) => setEndDate(e.target.value)} />
                                </span>
                            ) : null}
                        </div>
                        {hasActiveFilters ? (
                            <button
                                className="basic-button--small font-color--error"
                                onClick={() => {
                                    setSearchText(""); setCreatorUserTags([]); setSelectedTraitTags([])
                                    setQuickDate("all"); setStartDate(""); setEndDate(""); setSubmissionTag(null)
                                }}
                            >
                                Reset filters
                            </button>
                        ) : null}
                    </div>
                ) : (
                    <div className="flex center-items gap--medium margin-bottom--medium" style={{ flexWrap: "wrap" }}>
                        <SubmissionInput
                            selected_submission_tags={submissionTag ? [submissionTag] : []}
                            onSelect={(tag) => setSubmissionTag(tag || null)}
                            minimal={true}
                        />
                        {submissionTag
                            ? <button className="basic-button--small" onClick={() => setSubmissionTag(null)}>Show all plates</button>
                            : null}
                    </div>
                )}
                {focusPlateTag ? (
                    <Callout className="margin-bottom--medium" intent="primary" icon="locate">
                        <div className="flex center-items justify-space-between">
                            <span>
                                Showing plate <strong>{shownPlates?.[0]?.name ?? focusPlateTag}</strong>
                                {shownPlates?.length === 0 && !shownPlatesLoading ? " (not found)" : ""}
                            </span>
                            <button
                                className="basic-button--small"
                                onClick={() => setUrlSearchParams({}, { replace: true })}
                            >
                                ✕
                            </button>
                        </div>
                    </Callout>
                ) : null}
                {submissionTag ? (
                    <Callout className="margin-bottom--medium" intent="primary" icon="locate">
                        <div className="flex center-items justify-space-between">
                            <span>
                                Plates containing <SubmissionTitle tag={submissionTag} showEdit={false} showCopyToClipboard={false} />
                            </span>
                            <button className="basic-button--small" onClick={() => setSubmissionTag(null)}>
                                ✕
                            </button>
                        </div>
                    </Callout>
                ) : null}
                {warning ? (
                    <Callout className="margin-bottom--medium" intent="warning" icon="warning-sign">
                        <div className="flex center-items justify-space-between">
                            <span>{warning}</span>
                            <button className="basic-button--small" onClick={() => setWarning(null)}>✕</button>
                        </div>
                    </Callout>
                ) : null}
                {deleteIsError ? <div className="font-color--error">Failed to delete plate: {_.get(deleteError, "message", "")}</div> : null}
                {shownPlatesIsError ? <div className="font-color--error">Failed to load plates: {_.get(shownPlatesError, "message", "")}</div> : null}
                {shownPlatesLoading ? <div>Loading...</div> : null}
                <div className="div--expand padding--medium">
                    {!shownPlatesLoading && !shownPlatesIsError && (_.isArray(shownPlates) ? shownPlates.length : 0) === 0
                        ? <p className="text--muted">{hasActiveFilters ? "No plates match the current filters." : submissionTag ? "This submission was not measured on any plate yet." : "No plates yet. Create one to get started."}</p>
                        : null}
                    <div style={{ maxHeight: "70vh", overflowY: "scroll", paddingBottom: "3rem", paddingRight: "0.5rem" }} className="flex flex-column">
                        {_.isArray(shownPlates) ? shownPlates.map(plate => (
                            <PlateItem
                                key={plate.tag}
                                plate={plate}
                                onDelete={() => setDeleteTarget(plate)}
                                disabled={plate.n_used_wells > 0 || !isCurator}
                                isCurator={isCurator}
                                defaultExpanded={!!focusPlateTag && plate.tag === focusPlateTag}
                            />
                        )) : null}
                        {isCurator && _.isArray(shownPlates) && shownPlates.length >= limit ? (
                            <button className="basic-button--small margin-top--medium" onClick={() => setLimit(prev => prev + 50)}>
                                Show more ({shownPlates.length} shown)
                            </button>
                        ) : null}
                    </div>
                </div>
            </div>
        </div>
    )
}

const SUBMISSION_COLORS = [
    "#2f6f9f", "#c94f4f", "#4f9f59", "#b8862f", "#7d5ba6",
    "#3fa7a0", "#d16ba5", "#8a8f36", "#5b7dc4", "#a05c4f"
]

const submissionColor = (tag, submissions) => {
    const index = _.findIndex(submissions, s => s.submission_tag === tag)
    return SUBMISSION_COLORS[index % SUBMISSION_COLORS.length]
}

function PlateSubmissionsLayout({ plate }) {

    const { data: layout, isLoading, isError, error } =
        api.plates.plates.useGetPlateSubmissionsLayout({ tag: plate.tag })

    if (isLoading) return <div className="text--muted font-size--small margin-top--medium">Loading plate layout...</div>
    if (isError) return <div className="font-color--error font-size--small margin-top--medium">Failed to load plate layout: {_.get(error, "message", "")}</div>
    if (!layout) return null

    return (
        <div className="margin-top--medium">
            <div className="font-weight--bold" style={{ fontSize: "0.8rem", marginBottom: "0.4rem" }}>
                Submissions on this plate
            </div>
            {layout.submissions.length === 0 ? (
                <div className="text--muted font-size--small">No submissions measured on this plate yet.</div>
            ) : (
                <div className="flex" style={{ gap: "1rem", alignItems: "flex-start", flexWrap: "wrap" }}>
                    <div
                        style={{
                            display: "grid",
                            gridTemplateColumns: `repeat(${layout.columns}, 1.6rem)`,
                            gap: "2px",
                            justifyItems: "stretch"
                        }}
                    >
                        {layout.wells.map(well => {
                            const color = well.submission_tag ? submissionColor(well.submission_tag, layout.submissions) : "#e5e8eb"
                            return (
                                <div
                                    key={well.position}
                                    title={well.submission_tag
                                        ? `${well.position} : ${well.run_name ?? ""} (${layout.submissions.find(s => s.submission_tag === well.submission_tag)?.submission_label ?? well.submission_tag})`
                                        : `${well.position} : empty`}
                                    style={{
                                        backgroundColor: color,
                                        borderRadius: "3px",
                                        height: "1.6rem",
                                        opacity: well.submission_tag ? 1 : 0.6
                                    }}
                                />
                            )
                        })}
                    </div>
                    <div className="flex flex-column" style={{ gap: "0.25rem" }}>
                        {layout.submissions.map(s => (
                            <div key={s.submission_tag} className="flex center-items font-size--small" style={{ gap: "0.4rem" }}>
                                <span style={{
                                    backgroundColor: submissionColor(s.submission_tag, layout.submissions),
                                    width: "0.8rem",
                                    height: "0.8rem",
                                    borderRadius: "3px",
                                    display: "inline-block",
                                    flexShrink: 0
                                }} />
                                <span>
                                    <strong>{s.submission_label}</strong>
                                    {s.submission_title ? ` : ${s.submission_title}` : ""}
                                    {s.user_firstname || s.user_lastname ? ` (${_.compact([s.user_firstname, s.user_lastname]).join(" ")})` : ""}
                                    <span className="text--muted">{` ${s.n_wells} well${s.n_wells > 1 ? "s" : ""}`}</span>
                                </span>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    )
}

function PlateRunlists({ plate }) {

    const { data: runlists, isLoading, isError, error } =
        api.plates.plates.useGetPlateRunlists({ tag: plate.tag })

    if (isLoading) return <div className="text--muted font-size--small margin-top--medium">Loading runlists...</div>
    if (isError) return <div className="font-color--error font-size--small margin-top--medium">Failed to load runlists: {_.get(error, "message", "")}</div>
    if (!runlists || runlists.length === 0) return null

    return (
        <div className="margin-top--medium">
            <div className="font-weight--bold" style={{ fontSize: "0.8rem", marginBottom: "0.4rem" }}>
                Runlists using this plate
            </div>
            <div className="flex flex-column" style={{ gap: "0.15rem" }}>
                {runlists.map(rl => (
                    <div key={rl.runlist_tag} className="font-size--small">
                        <strong>{instrumentsText(rl) ?? "No instrument"}</strong>
                        {` \u00b7 ${rl.n_runs_on_plate} run${rl.n_runs_on_plate > 1 ? "s" : ""} on this plate`}
                        {` \u00b7 ${rl.submission_label}`}
                        {rl.user_firstname || rl.user_lastname ? ` ${_.compact([rl.user_firstname, rl.user_lastname]).join(" ")}` : ""}
                        {_.isNumber(rl.created_at) ? <>  <CreatedAt createdat={rl.created_at} /></> : null}
                    </div>
                ))}
            </div>
        </div>
    )
}

function PlateItem({ plate, onDelete, disabled, isCurator, defaultExpanded = false }) {

    const [showDetails, setShowDetails] = useState(defaultExpanded)

    return (
        <div className="flex margin-bottom--little">
            <button
                className="flex"
                onClick={() => setShowDetails(prev => !prev)}
                style={{
                    backgroundColor: "#fff",
                    borderRadius: "6px",
                    border: "none",
                    width: "100%",
                    cursor: "pointer",
                    textAlign: "left",
                    transition: "background-color 0.15s ease"
                }}
                onMouseEnter={e => e.currentTarget.style.backgroundColor = "#eaf1f8"}
                onMouseLeave={e => e.currentTarget.style.backgroundColor = "#fff"}
            >
                <div className="flex flex-column padding--medium width--full">
                    <div className="flex justify-space-between align-center" style={{ width: "100%", gap: "1rem" }}>
                        <div className="flex flex-column" style={{ gap: "0.1rem", flex: 1, minWidth: 0 }}>
                            <span style={{ fontSize: "0.9rem", fontWeight: 500, display: "inline-flex", alignItems: "center", gap: "0.35rem" }}>
                                <PlateColorDot color={getPlateColor(plate)} />{plate.name}
                            </span>
                            <span style={{ fontSize: "0.78rem", color: "#777" }}>
                                {plate.rows * plate.columns} wells ({plate.rows} × {plate.columns})
                            </span>
                        </div>
                        <div className="flex align-center" style={{ gap: "0.4rem", flexShrink: 0 }}>
                            <span style={{ fontSize: "0.75rem", color: "#777" }}>created by {plate.created_by}</span>
                            {_.isNumber(plate.created_at) ? <CreatedAt createdat={plate.created_at} /> : null}
                            {isCurator ? <PlatePrintButton plate={plate} /> : null}
                            {isCurator ? (
                                <button className="basic-button--small font-color--error" title={disabled ? "In use in a runlist, cannot be deleted" : "Delete"} onClick={(e) => {
                                        e.stopPropagation()
                                        if (!disabled) onDelete()
                                    }}
                                    disabled={disabled}
                                >
                                    ✕
                                </button>
                            ) : null}
                        </div>
                    </div>
                    {showDetails ? (
                        <>
                            <table style={{ width: "fit-content", fontSize: "0.75rem", textAlign: "left", marginTop: "0.5rem" }}>
                                <tbody>
                                    <tr>
                                        <th className="table-head-cell">Format</th>
                                        <td>{plate.rows} × {plate.columns} ({plate.rows * plate.columns} wells)</td>
                                    </tr>
                                    {(plate.applications || []).map(app => (
                                        <tr key={app.trait_tag}>
                                            <th className="table-head-cell">{app.attribute_text}</th>
                                            <td style={getPlateColor(plate) === app.trait_text ? { display: "flex", alignItems: "center", gap: "0.35rem" } : {}}>
                                                {getPlateColor(plate) === app.trait_text
                                                    ? <><PlateColorDot color={app.trait_text} /> {app.trait_text}</>
                                                    : app.trait_text}
                                            </td>
                                        </tr>
                                    ))}
                                    <tr>
                                        <th className="table-head-cell">Location</th>
                                        <td>{plate.location || dash}</td>
                                    </tr>
                                    <tr>
                                        <th className="table-head-cell">Description</th>
                                        <td>{plate.description || dash}</td>
                                    </tr>
                                    <tr>
                                        <th className="table-head-cell">Runlists / Submissions</th>
                                        <td>{plate.n_runlists ?? 0} runlist{_.toNumber(plate.n_runlists) !== 1 ? "s" : ""} / {plate.n_submissions ?? 0} submission{_.toNumber(plate.n_submissions) !== 1 ? "s" : ""}</td>
                                    </tr>
                                </tbody>
                            </table>
                            {isCurator ? (
                                <>
                                    <PlateRunlists plate={plate} />
                                    <PlateSubmissionsLayout plate={plate} />
                                </>
                            ) : (
                                <div className="text--muted font-size--small margin-top--medium">
                                    Plate usage (runlists and submissions on this plate) is only visible to curators and admins.
                                </div>
                            )}
                        </>
                    ) : null}
                </div>
            </button>
        </div>
    )
}
