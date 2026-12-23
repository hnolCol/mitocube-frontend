import _ from "lodash"
import PropTypes from "prop-types"
import GroupedTabs from "../core/navigation/tabs/GroupedTabs"
import { Outlet } from "react-router"

const ADMIN_TAB_GROUPS = [
    {
        text: "Experimental Metadata",
        tabs: [
            { text: "Attributes", to: "/admin/attributes" },
            { text: "Genotypes", to: "/admin/genotypes" },
            { text: "Modifications", to: "/admin/modifications" },
            { text: "Phenotypes", to: "/admin/phenotypes" },
            { text: "Annotations", to: "/admin/annotations" },
            { text: "Proteomes", to: "/admin/proteomes" },
            { text: "Crosslink Resources", to: "/admin/externalresources" },
        ]
    },
    {
        text: "People & Organizations",
        tabs: [
            { text: "Users", to: "/admin/users" },
            { text: "Research Groups", to: "/admin/researchgroup" },
            { text: "Consortiums", to: "/admin/consortiums" },
        ]
    },
    {
        text: "Samples & Protocols",
        tabs: [
            { text: "Plates", to: "/admin/plates" },
            { text: "Protocols", to: "/admin/protocols" },
            { text: "Modular Procedures", to: "/admin/modular-procedures" },
        ]
    },
    {
        text: "Quality Control",
        tabs: [
            { text: "QC Standards", to: "/admin/qc/standards" },
        ]
    },
    {
        text: "Instrument Maintenance",
        tabs: [
            { text: "Symptoms", to: "/admin/symptoms" },
            { text: "Spare Parts", to: "/admin/spareparts" },
            { text: "Procedures", to: "/admin/procedure" },
            { text: "External Services", to: "/admin/externalservice" },
        ]
    },
    {
        text: "Access & Security",
        tabs: [
            { text: "API Tokens", to: "/admin/pats" },
        ]
    },
    {
        text: "Sharing",
        tabs: [
            { text: "Consortiums", to: "/admin/sharing/consortiums" },
            { text: "Collaborations", to: "/admin/sharing/collaborations" },
        ]
    },
    {
        text: "States",
        tabs: [
            { text: "State", to: "/admin/states" },
        ]
    },
    {
        text: "Platform & Content",
        tabs: [
            { text: "News", to: "/admin/news" },
            { text: "Terms of Use", to: "/admin/terms-of-use" },
            { text: "Data Protection", to: "/admin/data-protection" },
            { text: "Impressum", to: "/admin/impressum" },
            { text: "Reports", to: "/admin/reports" },
        ]
    },
]

const CURATOR_ROLE = 3

function AdminHeader({ authenticationStatus }) {
    const isCurator = _.get(authenticationStatus, "role", 0) >= CURATOR_ROLE
    const curatorOnlyGroups = ["Access & Security", "Sharing", "Quality Control"]
    const groups = ADMIN_TAB_GROUPS.filter((group) => !curatorOnlyGroups.includes(group.text) || isCurator)
    return (
        <div className="no-scroll div--expand">
            <GroupedTabs groups={groups} />
            <div className="no-scroll div--expand">
                <Outlet />
            </div>
        </div>
    )
}

export default AdminHeader