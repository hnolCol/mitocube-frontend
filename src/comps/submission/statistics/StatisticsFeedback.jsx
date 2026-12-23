import _ from "lodash"

export function StatisticsFeedback({ isError, error, isLoading, isSuccess, hasData }) {
    return <>
        {isError ? <div className="font-color--error">Failed to load statistics. {_.get(error, "message", "")}</div> : null}
        {isLoading ? <div>Loading...</div> : null}
        {isSuccess && !hasData ? <div>No data available yet.</div> : null}
    </>
}
