import { useState } from "react";
import { Button, Intent, Tooltip } from "@blueprintjs/core";
import _ from "lodash";
import { api } from "@/api";

const CURATOR_ROLE = 3   // must match UserRolesEnum.CURATOR in the backend

/**
 * Download button for the per-submission archive zip: the folder structure
 * with the README, the submission state report and the sample list. Only
 * curators and admins can see it (also enforced by the backend).
 *
 * @param {Object} props
 * @param {String} props.submission_tag The submission tag
 * @param {Number|String} [props.userRole] The role of the current user
 * @returns {JSX.Element|null}
 */
export function DownloadArchiveButton({ submission_tag, userRole }) {
    const [hasError, setHasError] = useState(false)
    const { mutate, isPending } = api.submissions.core.useDownloadSubmissionArchiveFile()

    const isCurator = _.isNumber(userRole) && userRole >= CURATOR_ROLE
    if (!isCurator || !_.isString(submission_tag)) return null

    const handleDownload = () => {
        setHasError(false)
        mutate(
            { tag: submission_tag },
            {
                onSuccess: (blob) => {
                    const url = URL.createObjectURL(blob)
                    const link = document.createElement("a")
                    link.href = url
                    link.download = `${submission_tag}.zip`
                    document.body.appendChild(link)
                    link.click()
                    document.body.removeChild(link)
                    URL.revokeObjectURL(url)
                },
                onError: () => setHasError(true)
            }
        )
    }

    return (
        <Tooltip
            content={hasError ? "Archive download failed. Please try again." : "Download the submission folder structure (zip)"}
            placement="bottom"
            intent={hasError ? Intent.DANGER : undefined}
        >
            <Button
                icon="archive"
                variant="minimal"   
                loading={isPending}
                intent={hasError ? Intent.DANGER : Intent.PRIMARY}
                onClick={handleDownload}
            />
        </Tooltip>
    )
}
