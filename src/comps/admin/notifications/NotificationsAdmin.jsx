import PropTypes from "prop-types"
import _ from "lodash"
import { useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { Button, Callout, Checkbox, Dialog, FormGroup, HTMLTable, InputGroup, TextArea } from "@blueprintjs/core"
import { api } from "@/api"
import Loading from "@/comps/core/base/loading"
import { RestrictedAreaCallout } from "@/comps/core/base/callouts/RestrictedAreaCallout"

const ADMIN_ROLE = 4 // must match UserRolesEnum.ADMIN in the backend

// fixed recipient groups (must match NotificationRecipientGroupsEnum in the backend)
const RECIPIENT_GROUPS = [
    { group: "curators", label: "Curator and above" },
    { group: "admins", label: "Admin only" },
    { group: "creator", label: "Submission creator" },
]

/**
 * @description Dialog to add a new notification email address. The events
 * matrix (who gets which email) is managed in the table itself; here the
 * address is created with an optional preselection of events.
 */
function AddNotificationEmailDialog({ isOpen, events, onClose }) {

    const queryClient = useQueryClient()
    const [email, setEmail] = useState("")
    const [selectedEvents, setSelectedEvents] = useState([])
    const [error, setError] = useState(null)
    const { mutate: postNotificationEmail, isPending } = api.notifications.usePostNotificationEmail()

    const invalidate = () => queryClient.invalidateQueries({ queryKey: ["getNotificationEmails"] })

    const handleAdd = () => {
        setError(null)
        if (_.isEmpty(_.trim(email)) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(_.trim(email))) {
            setError("Please enter a valid email address.")
            return
        }
        postNotificationEmail({ email: _.trim(email), events: selectedEvents }, {
            onSuccess: () => {
                invalidate()
                setEmail("")
                setSelectedEvents([])
                onClose(true)
            },
            onError: err => setError(err?.response?.data?.detail || "The request failed.")
        })
    }

    return (
        <Dialog title="Add notification email" isOpen={isOpen} onClose={() => onClose(false)} canOutsideClickClose={false}>
            <div style={{ padding: "16px", maxWidth: "560px" }}>
                <FormGroup label="Email address" helperText="The address does not need to belong to a registered user.">
                    <InputGroup
                        value={email}
                        onChange={e => setEmail(e.target.value)}
                        placeholder="lab@example.com"
                        disabled={isPending}
                    />
                </FormGroup>
                <FormGroup label="Events">
                    {_.map(events, event => (
                        <Checkbox
                            key={event.event}
                            label={event.label}
                            checked={_.includes(selectedEvents, event.event)}
                            disabled={isPending}
                            onChange={e => setSelectedEvents(prev =>
                                e.target.checked ? _.concat(prev, [event.event]) : _.without(prev, event.event))}
                        />
                    ))}
                </FormGroup>
                {error ? <Callout intent="danger" style={{ marginTop: "8px" }}>{error}</Callout> : null}
                <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", marginTop: "16px" }}>
                    <Button text="Cancel" onClick={() => onClose(false)} />
                    <Button text="Add" intent="primary" loading={isPending} onClick={handleAdd} />
                </div>
            </div>
        </Dialog>
    )
}

AddNotificationEmailDialog.propTypes = {
    isOpen: PropTypes.bool.isRequired,
    events: PropTypes.array.isRequired,
    onClose: PropTypes.func.isRequired
}

/**
 * @description One row of the notification matrix: an email address with a
 * checkbox per event and a delete button. Ticking a checkbox persists the
 * complete event list of the address.
 */
function NotificationEmailRow({ notificationEmail, events, isAdmin }) {

    const queryClient = useQueryClient()
    const [error, setError] = useState(null)
    const { mutate: editNotificationEmailEvents } = api.notifications.useEditNotificationEmailEvents()
    const { mutate: deleteNotificationEmail, isPending: isDeleting } = api.notifications.useDeleteNotificationEmail()

    const invalidate = () => queryClient.invalidateQueries({ queryKey: ["getNotificationEmails"] })

    const toggleEvent = (event) => {
        setError(null)
        const nextEvents = _.includes(notificationEmail.events, event)
            ? _.without(notificationEmail.events, event)
            : _.concat(notificationEmail.events, [event])
        editNotificationEmailEvents({ tag: notificationEmail.tag, events: nextEvents }, {
            onSuccess: invalidate,
            onError: () => setError("Could not update the subscriptions.")
        })
    }

    const handleDelete = () => {
        setError(null)
        deleteNotificationEmail({ tag: notificationEmail.tag }, {
            onSuccess: invalidate,
            onError: () => setError("Could not delete the address.")
        })
    }

    return (
        <tr>
            <td style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <span>{notificationEmail.email}</span>
                <Button small minimal icon="trash" intent="danger" loading={isDeleting}
                        disabled={!isAdmin} onClick={handleDelete} aria-label={`Delete ${notificationEmail.email}`} />
                {error ? <span style={{ color: "#cd4246" }}>{error}</span> : null}
            </td>
            {_.map(events, event => (
                <td key={event.event} style={{ textAlign: "center" }}>
                    <Checkbox
                        checked={_.includes(notificationEmail.events, event.event)}
                        disabled={!isAdmin}
                        onChange={() => toggleEvent(event.event)}
                        aria-label={`${notificationEmail.email} ${event.label}`}
                    />
                </td>
            ))}
        </tr>
    )
}

NotificationEmailRow.propTypes = {
    notificationEmail: PropTypes.object.isRequired,
    events: PropTypes.array.isRequired,
    isAdmin: PropTypes.bool
}

/**
 * @description Subject and body text of one notification event; both support
 * placeholders like {title}, {tag}, {state} and {url} that are filled with the
 * event context when the email is sent.
 */
function NotificationEventTextSection({ eventText, isAdmin }) {

    const [subject, setSubject] = useState(eventText.subject)
    const [body, setBody] = useState(eventText.body)
    const [recipientGroups, setRecipientGroups] = useState(eventText.recipient_groups || [])
    const [saved, setSaved] = useState(false)
    const { mutate: editNotificationEventText, isPending } = api.notifications.useEditNotificationEventText()

    const handleSave = () => {
        setSaved(false)
        editNotificationEventText({ event: eventText.event, subject, body, recipient_groups: recipientGroups }, {
            onSuccess: () => setSaved(true)
        })
    }

    return (
        <div style={{ border: "1px solid #dce0e5", borderRadius: "6px", padding: "12px" }}>
            <FormGroup label="Subject" labelInfo={eventText.event}>
                <InputGroup value={subject} onChange={e => setSubject(e.target.value)} disabled={!isAdmin || isPending} />
            </FormGroup>
            <FormGroup label="Body" helperText="Placeholders: {title}, {tag}, {state}, {sample_tag}, {user}, {url}">
                <TextArea
                    value={body}
                    onChange={e => setBody(e.target.value)}
                    disabled={!isAdmin || isPending}
                    fill
                    rows={4}
                />
            </FormGroup>
            <FormGroup label="Recipients" helperText="User groups that receive this notification email in addition to the subscribed addresses.">
                {_.map(RECIPIENT_GROUPS, group => (
                    <Checkbox
                        key={group.group}
                        label={group.label}
                        checked={_.includes(recipientGroups, group.group)}
                        disabled={!isAdmin || isPending}
                        onChange={e => setRecipientGroups(prev =>
                            e.target.checked ? _.concat(prev, [group.group]) : _.without(prev, group.group))}
                    />
                ))}
            </FormGroup>
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Button small text="Save text" intent="primary" disabled={!isAdmin || isPending} loading={isPending} onClick={handleSave} />
                {saved ? <span style={{ color: "#238b2c" }}>Saved.</span> : null}
            </div>
        </div>
    )
}

NotificationEventTextSection.propTypes = {
    eventText: PropTypes.object.isRequired,
    isAdmin: PropTypes.bool
}

/**
 * @description Admin page to manage email notifications. Email addresses are
 * added independently of the user list and ticked on/off per fixed event in a
 * table-like matrix; the email subject/body text per event is editable too.
 * @param {Object} props
 * @param {Number} props.userRole - The role of the signed in user.
 * @returns {JSX.Element} The notification management view.
 */
export function NotificationsAdmin({ userRole }) {

    const isAdmin = _.isFinite(_.toNumber(userRole)) && _.toNumber(userRole) >= ADMIN_ROLE

    const [isAddDialogOpen, setIsAddDialogOpen] = useState(false)

    const { data: notificationEmails, isLoading: isLoadingEmails } = api.notifications.useGetNotificationEmails()
    const { data: events, isLoading: isLoadingEvents } = api.notifications.useGetNotificationEvents()
    const { data: eventTexts, isLoading: isLoadingEventTexts } = api.notifications.useGetNotificationEventTexts()

    const isLoading = isLoadingEmails || isLoadingEvents || isLoadingEventTexts
    const eventList = _.isArray(events) ? events : []
    const emailList = _.isArray(notificationEmails) ? notificationEmails : []
    const eventTextList = _.isArray(eventTexts) ? eventTexts : []

    return (
        <div className="flex flex-column container--scroll-y-hide-x padding--medium gap--medium-small" style={{ height: "100%" }}>
            <h3 className="margin--none">Notifications</h3>
            {!isAdmin ? <RestrictedAreaCallout nounPlural="Notifications" operations="adding, removing and subscribing notification emails" /> : null}
            {isLoading ? <Loading /> : (
                <>
                    <div style={{ display: "flex", justifyContent: "flex-end" }}>
                        <Button text="Add email" icon="plus" intent="primary" disabled={!isAdmin} onClick={() => setIsAddDialogOpen(true)} />
                    </div>
                    <HTMLTable bordered striped compact style={{ width: "100%" }}>
                        <thead>
                            <tr>
                                <th>Email</th>
                                {_.map(eventList, event => <th key={event.event} style={{ textAlign: "center" }}>{event.label}</th>)}
                            </tr>
                        </thead>
                        <tbody>
                            {_.map(emailList, notificationEmail => (
                                <NotificationEmailRow
                                    key={notificationEmail.tag}
                                    notificationEmail={notificationEmail}
                                    events={eventList}
                                    isAdmin={isAdmin}
                                />
                            ))}
                            {_.isEmpty(emailList) ? (
                                <tr><td colSpan={eventList.length + 1} style={{ textAlign: "center", color: "#5f6b7c" }}>No notification emails yet.</td></tr>
                            ) : null}
                        </tbody>
                    </HTMLTable>
                    <h4 className="margin--none">Email texts</h4>
                    {_.map(eventTextList, eventText => (
                        <NotificationEventTextSection key={eventText.event} eventText={eventText} isAdmin={isAdmin} />
                    ))}
                </>
            )}
            <AddNotificationEmailDialog
                isOpen={isAddDialogOpen}
                events={eventList}
                onClose={() => setIsAddDialogOpen(false)}
            />
        </div>
    )
}
