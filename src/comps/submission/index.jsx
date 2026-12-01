import { Outlet } from "react-router";
import _ from "lodash";
import Tabs from "../core/navigation/tabs";


const CURATOR_ROLE = 3 // must match UserRolesEnum.CURATOR in the backend


function SubmissionHeader({ userRole = 0 }) {

    const tabs = [
        { text: "Submissions", to: "/submissions" },
        { text: "New Submission", to: "/submissions/new" },
        { text: "Explore", to: "/submissions/explore" },
        { text: "Organize", to: "/submissions/organize" },
        // { text: "Modular Processes", to: "/submissions/modular-processes" },
        { text: "Statistics", to: "/submissions/statistics" },
        // { text : "Help", to : "/submissions/help"}]
    ]

    if (_.isNumber(userRole) && userRole >= CURATOR_ROLE) {
        tabs.push({ text: "Heartbeat", to: "/submissions/heartbeat" })
    }

    return (
        <div className="no-scroll div--expand">
            <Tabs tabs={tabs} />
            <div className="no-scroll div--expand">

                <Outlet />
            </div>

        </div>
    )
}

export default SubmissionHeader
