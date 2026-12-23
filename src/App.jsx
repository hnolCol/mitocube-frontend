import "./comps/core/core.css";

import "@blueprintjs/core/lib/css/blueprint.css";
import "@blueprintjs/icons/lib/css/blueprint-icons.css";
import "@blueprintjs/select/lib/css/blueprint-select.css";
// import "@blueprintjs/popover2/lib/css/blueprint-popover2.css";
import "@blueprintjs/datetime2/lib/css/blueprint-datetime2.css";
import "@blueprintjs/table/lib/css/table.css";

import "react-grid-layout/css/styles.css";
import 'react-grid-layout/node_modules/react-resizable/css/styles.css'

import _ from "lodash";
import { useEffect, useState } from "react";
import { Navigate, Route, Routes, useLocation, useNavigate } from "react-router";



/* Core layout / navigation */
import Leftbar from "./comps/core/navigation/dashboard/Leftbar";
import Topbar from "./comps/core/navigation/dashboard/Topbar";

/* Routes / route guards */
import { ProtectedRoute } from "./comps/core/routes/ProtectedRoute";

/* Authentication / Login */
import Login from "./comps/login";

import { PolicyGate } from "./comps/admin/policy/PolicyGate";
import { PendingConsortiumShareRequestDialog } from "./comps/core/base/user/PendingConsortiumShareRequestDialog";
import { PendingCollaborationRequestDialog } from "./comps/core/base/user/PendingCollaborationRequestDialog";
import { SubmissionExplore } from "./comps/submission/explore";

/* Submission area */
import SubmissionHeader from "./comps/submission";
import SubmissionView from "./comps/submission/view";
import SubmissionHelp from "./comps/submission/help";
import SubmissionStatistics from "./comps/submission/statistics";
import SubmissionHeartbeat from "./comps/submission/heartbeat";
import { OrganizeSubmissions } from "./comps/submission/organize";
import { ModularProcesses } from "./comps/submission/organize/ModularProcesses";
import InitialSubmission from "./comps/submission/new/InitialSubmission";
import AddExistingSubmission from "./comps/submission/add";

/* Analysis / dataset pages */
import SubmissionAnalysisHeader from "./comps/analysis";
import SubmissionOverview from "./comps/analysis/overview";
import DatasetHeatmap from "./comps/analysis/heatmap";
import DatasetVolcanoPlot from "./comps/analysis/volcano";
import DatasetQC from "./comps/analysis/qc";
import DatasetPCA from "./comps/analysis/pca";
import DatasetPrecursors from "./comps/analysis/precursors";
import DatasetHelp from "./comps/analysis/help";
import Runlist from "./comps/analysis/runlist";
import {SubmissionSamples} from "./comps/analysis/samples";
import {DatasetFeatureView} from "./comps/analysis/features";
import Timeline from "./comps/analysis/timeline";
import { MitomapNetwork } from "./comps/analysis/mitomap";
import { SubmissionComments } from "./comps/submission/comments/index"
import { SubmissionMetatextsPage } from "./comps/submission/view/SubmissionMetatextsPage"
import { SubmissionLinksPage } from "./comps/submission/view/SubmissionLinksPage"
import { SubmissionSequencesPage } from "./comps/submission/view/SubmissionSequencesPage"
/* Protein pages */
import ProteinHeader from "./comps/protein";
import ProteinSelection from "./comps/protein/selection";
import { ProteinPage } from "./comps/protein/charts/overview";

/* Compare area (cross-submission) */
import CompareHeader from "./comps/compare";
import { CompareVolcanoPlot } from "./comps/compare/volcano";

/* Performance area */
import PerformanceHeader from "./comps/performance";
import PerformanceOverview from "./comps/performance/overview";
import PerformanceRuns from "./comps/performance/runs";
import PerformanceInstruments from "./comps/performance/instruments";
import { InstrumentView } from "./comps/performance/instruments/View";

/* Admin area */
import AdminHeader from "./comps/admin";
import { AdminGenotypes } from "./comps/admin/genotypes/Genotypes";
import { AdminModifications } from "./comps/admin/modifications";
import { AdminProteomes } from "./comps/admin/proteomes/Proteomes";
import { AdminResearchGroup } from "./comps/admin/researchgroup/ResearchGroups";
import { AdminConsortium } from "./comps/admin/consortiums/Consortiums";
import { UsersAdminView } from "./comps/admin/users/index";
import { UserView } from "./comps/admin/users/View";
import { AttributesAdminView } from "./comps/admin/attributes/index";
import { AttributeDetailView } from "./comps/admin/attributes/AttributeDetailView";
import { AdminSymptoms } from "./comps/admin/symptoms/Symptoms";
import { AdminSparepart } from "./comps/admin/spareparts/Sparepart";
import { AdminExternalService } from "./comps/admin/externalservice/ExternalService";
import { AdminAnnotations } from "./comps/admin/annotations/Annotations";
import { NewsManagement } from "./comps/admin/news/NewsManagement";
import { AdminPhenotypeAssociations } from "./comps/admin/phenotypes/AdminPhenotypeAssociation";
import { AdminProtocols } from "./comps/admin/protocols/Protocols";
import { AdminExternalResources } from "./comps/admin/externalresources/AdminExternalResources";
import { PolicyManagement, TERMS_OF_USE, DATA_PROTECTION } from "./comps/admin/policy/PolicyManagement";
import { ImpressumManagement } from "./comps/admin/impressum/ImpressumManagement";
import { PATsAdminView } from "./comps/admin/pats";
import { Impressum } from "./comps/core/documents/Impressum";
import { PlatesAdmin } from "./comps/admin/plates/PlatesAdmin";
import { ModularProceduresAdmin } from "./comps/admin/modularprocedures/ModularProceduresAdmin";
import { StatesAdmin } from "./comps/admin/states/StatesAdmin";
import { NotificationsAdmin } from "./comps/admin/notifications/NotificationsAdmin";
import { ModularProcedureBoard } from "./comps/modularprocedures/ModularProcedureBoard";
import { ModularProceduresExecutionsOverview } from "./comps/modularprocedures/ModularProceduresExecutionsOverview";
import { ExecutionSetupPage } from "./comps/modularprocedures/ExecutionSetupPage";
import { AdminReports } from "./comps/admin/reports/Reports";
import { CollaborationSharingOverview } from "./comps/admin/sharing/SharingOverview";
import { ConsortiumSharingOverview } from "./comps/admin/sharing/SharingOverview";
/* Other pages / utilities */
import PTM from "./comps/ptm";
import Welcome from "./comps/welcome";
import { AdminProcedure } from "./comps/admin/procedure/Procedure";

import ContactTicketForm from "./comps/core/tickets/ContactTicketForm";
import CompactApp from "./comps/compact";

import { SubmissionExclusivelyQuantified } from "./comps/analysis/exclusively";

import { api } from "./api";
import { SubmissionCompare } from "./comps/analysis/compare";
import { queryClient } from "./api/queryClient";
import { UNAUTHORIZED_EVENT } from "./api/apiClient";
import { getItemFromLocalStorage } from "./services/localstorage";



const initAuthenticationStatus = {
  isAuth: false,
  token: "", // JWT token string
  tag: undefined, // user tag
  role: 0, // user role encoded as integer
  verified: false,
};

const initApplicationInfo = {
  app_name: undefined,
  app_description: undefined,
  version: "0.0",
  lead_contact: undefined,
  email: "",
};

function App() {
  const [tokenFromStorage, setTokenFromStorage] = useState({ token: undefined, locationPathName: "/" });
  const [sessionCheckFailed, setSessionCheckFailed] = useState(false);
  const [logoutReason, setLogoutReason] = useState(undefined);
  const [authenticationStatus, setAuthenticationStatus] = useState(initAuthenticationStatus);
  const [applicationInfo, setApplicationInfo] = useState(initApplicationInfo);

  // set up filter for datasets/submissions
  const [submissionsQuery, setSubmissionQuery] = useState({ attributes: "", plain: "", minimalView: false, detailView: getItemFromLocalStorage({ itemName: "submissionsDetailView" }).itemValue === "true" });
  const [submissionFilter, setSubmissionFilter] = useState({});

  const location = useLocation();
  const redirect = useNavigate();
  const basePathName = location.pathname.split("/")[1];

  const {
    data: isTokenValid,
    isSuccess: tokenValidSuccess,
    isLoading: tokenValidIsLoading,
    isFetching: tokenValidIsFetching,
    isError: tokenValidIsError,
    error: tokenValidError,
    refetch: refetchTokenValid,
  } = api.authentication.token.useGetTokenValid(
    {},
    {
      // the session is validated via the HttpOnly access-token cookie; check it only if not yet
      // authenticated and the last check did not already fail (prevents refresh/logout loops).
      enabled: !authenticationStatus.isAuth && !sessionCheckFailed,
      retry: false,
    }
    );

  const { mutateAsync: refreshSession } = api.authentication.session.useRefreshSession();
  const { mutate: logoutSession } = api.authentication.session.useLogoutSession();

  useEffect(() => {
    // Store the location.pathname and search params for redirect after login
    const search = location.search || "";
    setTokenFromStorage((prevValues) => ({ ...prevValues, locationPathName: location.pathname, locationSearch: search }));
  }, []);

  useEffect(() => {
    // Use effect if token string was found in storage.d
    if (tokenValidError && !_.has(tokenValidError, "response.status")) { setSessionCheckFailed(true); logout(); return; }
    if (tokenValidIsError && (_.isUndefined(tokenValidError) || _.isUndefined(tokenValidError.response) || tokenValidError.response.status === 401)) {
      // access token missing/expired: renew the session once via the refresh-token cookie
      refreshSession().then(() => refetchTokenValid()).catch(() => { setSessionCheckFailed(true); logout(); });
    } else if (_.isObject(isTokenValid) && isTokenValid.success) {
        setAuthenticationStatus({
          isAuth: true,
          token: "",
          verified: isTokenValid.verified,
          tag: isTokenValid.tag,
          role: isTokenValid.role,
        });
      
        const redirectPath = tokenFromStorage.locationPathName === "/" ? "/index" : tokenFromStorage.locationPathName;
        const redirectSearch = tokenFromStorage.locationSearch || "";
        redirect(redirectPath + redirectSearch);
    }
  }, [tokenValidSuccess, _.isObject(isTokenValid), tokenValidIsError]);

  useEffect(() => {
    const onUnauthorized = (event) => {
      setLogoutReason(event?.detail?.reason)
      logout()
    };
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
  }, []);

  /**
   * @description Logs the user out by revoking the refresh token server-side (clears the
   * HttpOnly auth cookies) and resetting the local auth state. Redirects the user to '/'.
   */
  const logout = () => {
    logoutSession();
    queryClient.clear();
    setAuthenticationStatus(initAuthenticationStatus);
    setTokenFromStorage({ token: undefined, locationPathName: "/" });
    redirect("/");
  };

  // Reduced app for small screens (e.g. iPad): rendered fullscreen without the dashboard grid.
  if (basePathName === "compact") {
    return (
      <Routes>
        <Route
          path="/compact"
          element={
            <ProtectedRoute isAuthenticated={authenticationStatus.isAuth} isLoadingToken={tokenValidIsFetching || tokenValidIsLoading}>
              <CompactApp authenticationStatus={authenticationStatus} />
            </ProtectedRoute>
          }
        />
      </Routes>
    );
  }

  return (
    <div className="dashboard__grid no-scroll">
      <div className="dashboard__grid__left bg--lightgrey">
        <Leftbar isAuthenticated={authenticationStatus.isAuth} {...{ basePathName }} />
      </div>

      <div className="dashboard__grid__top-row bg--lightgrey">
        <Topbar {...{ basePathName, authenticationStatus, logout, user_tag : authenticationStatus.tag }} />
      </div>

      <div className="dashboard__grid__fill-center">
      <PolicyGate enabled={authenticationStatus.isAuth}>

        <Routes>
          <Route
            path="/"
            element={<Login {...{ setAuthenticationStatus, redirectedFrom: tokenFromStorage.locationPathName, logoutReason }} />}
          />

          {/* Redirected after successful login */}
          <Route
            path="/index"
            element={
              <ProtectedRoute isAuthenticated={authenticationStatus.isAuth} isLoadingToken={tokenValidIsFetching || tokenValidIsLoading}>
                <Welcome {...{ authenticationStatus, applicationInfo, setApplicationInfo }} />
              </ProtectedRoute>
            }
          />

          <Route
            path="/protein"
            element={
              <ProtectedRoute isAuthenticated={authenticationStatus.isAuth} isLoadingToken={tokenValidIsFetching || tokenValidIsLoading}>
                <ProteinHeader />
              </ProtectedRoute>
            }
          >
            <Route path="/protein/selection" element={<ProteinSelection {...{ authenticationStatus }} />} />
            <Route path="/protein/:ID" element={<ProteinPage {...{ authenticationStatus }} />} />
          </Route>

          <Route
            path="/ptm"
            element={
              <ProtectedRoute isAuthenticated={authenticationStatus.isAuth} isLoadingToken={tokenValidIsFetching || tokenValidIsLoading}>
                <PTM />
              </ProtectedRoute>
            }
          />

          <Route
            path="/datasets"
            element={
              <ProtectedRoute isAuthenticated={authenticationStatus.isAuth} isLoadingToken={tokenValidIsFetching || tokenValidIsLoading}>

                <SubmissionView {...{ authenticationStatus, logout, submissionFilter, setSubmissionFilter, submissionsQuery, setSubmissionQuery, validState : 50 }} />
              </ProtectedRoute>
            }
          />

          {/* Modular Procedures Routes */}
          <Route
            path="/modular-procedures"
            element={
              <ProtectedRoute isAuthenticated={authenticationStatus.isAuth} isLoadingToken={tokenValidIsFetching || tokenValidIsLoading}>
                <ModularProcedureBoard userRole={authenticationStatus.role} userTag={authenticationStatus.tag} />
              </ProtectedRoute>
            }
          />
          <Route
            path="/modular-procedures/setup"
            element={
              <ProtectedRoute isAuthenticated={authenticationStatus.isAuth} isLoadingToken={tokenValidIsFetching || tokenValidIsLoading}>
                <ExecutionSetupPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/modular-procedures/setup/:execution_tag"
            element={
              <ProtectedRoute isAuthenticated={authenticationStatus.isAuth} isLoadingToken={tokenValidIsFetching || tokenValidIsLoading}>
                <ExecutionSetupPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/modular-procedures/executions"
            element={
              <ProtectedRoute isAuthenticated={authenticationStatus.isAuth} isLoadingToken={tokenValidIsFetching || tokenValidIsLoading}>
                <ModularProceduresExecutionsOverview userRole={authenticationStatus.role} />
              </ProtectedRoute>
            }
          />

          {/* Performance Routes */}
          <Route
            path="/performance"
            element={
              <ProtectedRoute isAuthenticated={authenticationStatus.isAuth} isLoadingToken={tokenValidIsFetching || tokenValidIsLoading}>
                <PerformanceHeader />
              </ProtectedRoute>
            }
          >
            <Route index element={<PerformanceOverview />} />
            <Route path="/performance/overview" element={<PerformanceOverview />} />
            <Route path="/performance/instruments/" element={<PerformanceInstruments />} />
            <Route path="/performance/instruments/:instrument_tag" element={<InstrumentView />} />
            <Route path="/performance/runs" element={<PerformanceRuns />} />
            {/* <Route path="/performance/help" element={<h3>Help</h3>}/> */}
          </Route>

          {/* Cross-Submission Analysis Routes
          <Route
            path="/analysis"
            element={
              <ProtectedRoute isAuthenticated={authenticationStatus.isAuth} isLoadingToken={tokenValidIsFetching || tokenValidIsLoading}>
                <CrossSubmissionAnalysisHeader />
              </ProtectedRoute>
            }
          >
            <Route index element={<Navigate to="/analysis/conditions" replace />} />
            <Route path="/analysis/conditions" element={<ConditionEffects />} />
            <Route path="/analysis/attributes" element={<AttributeEffects />} />
            <Route path="/analysis/attribute-proteins" element={<AttributeProteinEffects />} />
          </Route> */}

          {/* Compare Routes (cross-submission, not bound to a submission tag) */}
          <Route
            path="/compare"
            element={
              <ProtectedRoute isAuthenticated={authenticationStatus.isAuth} isLoadingToken={tokenValidIsFetching || tokenValidIsLoading}>
                <CompareHeader />
              </ProtectedRoute>
            }
          >
            <Route index element={<Navigate to="/compare/volcano" replace />} />
            <Route path="/compare/volcano" element={<CompareVolcanoPlot {...{ logout }} />} />
          </Route>

          {/* Submission Routes */}
          <Route
            path="/submissions"
            element={
              <ProtectedRoute isAuthenticated={authenticationStatus.isAuth} isLoadingToken={tokenValidIsFetching || tokenValidIsLoading}>
                <SubmissionHeader userRole={authenticationStatus.role} />
              </ProtectedRoute>
            }
          >
            <Route index element={<SubmissionView {...{ authenticationStatus, logout, submissionFilter, setSubmissionFilter, submissionsQuery, setSubmissionQuery }} />} />
            <Route path="/submissions/new" element={<InitialSubmission {...{ authenticationStatus, logout }} />} />
            <Route
              path="/submissions/view"
              element={<SubmissionView {...{ authenticationStatus, logout, submissionFilter, setSubmissionFilter, submissionsQuery, setSubmissionQuery }} />}
            />
            <Route path="/submissions/existing" element={<AddExistingSubmission {...{ authenticationStatus, logout }} />} />
            <Route path="/submissions/organize" element={<OrganizeSubmissions userRole={authenticationStatus.role} />} />
            <Route path="/submissions/heartbeat" element={<SubmissionHeartbeat userRole={authenticationStatus.role} />} />
            {/* <Route path="/submissions/modular-processes" element={<ModularProcesses userRole={authenticationStatus.role} userTag={authenticationStatus.tag} />} /> */}
            <Route path="/submissions/help" element={<SubmissionHelp authStatus={authenticationStatus} />} />
            <Route
              path="/submissions/statistics"
              element={<SubmissionStatistics {...{ authenticationStatus, logout, submissionFilter, setSubmissionFilter, submissionsQuery, setSubmissionQuery }} />}
            />
            <Route
              path="/submissions/explore"
              element={
                <ProtectedRoute isAuthenticated={authenticationStatus.isAuth} isLoadingToken={tokenValidIsFetching || tokenValidIsLoading}>
                  <SubmissionExplore user_tag={authenticationStatus.tag} />
                </ProtectedRoute>
              }
            />
          </Route>
          <Route
            path="/submissions/:tag"
            element={
              <ProtectedRoute isAuthenticated={authenticationStatus.isAuth} isLoadingToken={tokenValidIsFetching || tokenValidIsLoading}>
                <SubmissionAnalysisHeader {...{ authenticationStatus, logout }} />
              </ProtectedRoute>
            }
          >
            <Route path="/submissions/:tag" element={<SubmissionOverview {...{ logout, user_tag : authenticationStatus.tag }} />} />
            <Route path="/submissions/:tag/features" element={<DatasetFeatureView {...{ logout }} />} />
            <Route path="/submissions/:tag/precursors" element={<DatasetPrecursors {...{ logout }} />} />
            <Route path="/submissions/:tag/samples" element={<SubmissionSamples {...{ logout }} />} />
            <Route path="/submissions/:tag/volcano" element={<DatasetVolcanoPlot {...{ logout }} />} />
            <Route path="/submissions/:tag/compare" element={<SubmissionCompare {...{ logout }} />} />
            <Route path="/submissions/:tag/exclusively" element={<SubmissionExclusivelyQuantified {...{ logout }} />} />
            <Route path="/submissions/:tag/heatmap" element={<DatasetHeatmap {...{}} />} />
            <Route path="/submissions/:tag/pca" element={<DatasetPCA {...{ logout }} />} />
            <Route path="/submissions/:tag/qc" element={<DatasetQC {...{ logout }} />} />
            <Route path="/submissions/:tag/annotationmap" element={<MitomapNetwork />} />
            <Route path="/submissions/:tag/timeline" element={<Timeline {...{ logout }} />} />
            <Route path="/submissions/:tag/runlist" element={<Runlist />} />
            <Route path="/submissions/:tag/help" element={<div><DatasetHelp /></div>} />
            <Route path="/submissions/:tag/metatext" element={<SubmissionMetatextsPage />} />
            <Route path="/submissions/:tag/links" element={<SubmissionLinksPage />} />
            <Route path="/submissions/:tag/sequences" element={<SubmissionSequencesPage />} />
            <Route path="/submissions/:tag/comments" element={<SubmissionComments submission_tag={location.pathname.split("/")[2]} />} />
          </Route>

          {/* <Route
            path="/ai/chat"
            element={
              <ProtectedRoute isAuthenticated={authenticationStatus.isAuth} isLoadingToken={tokenValidIsFetching || tokenValidIsLoading}>
                <AIPage />
              </ProtectedRoute>
            }
          /> */}

          <Route
            path="/admin"
            element={
              <ProtectedRoute isAuthenticated={authenticationStatus.isAuth} isLoadingToken={tokenValidIsFetching || tokenValidIsLoading}>
                {/* // isAdmin={authenticationStatus.role === 4} */}
                <AdminHeader {...{ authenticationStatus }} />
              </ProtectedRoute>
            }
          >
            {/* <Route index element={<div>Admin Settings</div>} />  */}
            <Route index path="/admin/" element={<AttributesAdminView {...{ authenticationStatus, userRole: authenticationStatus.role }} />} />
            <Route path="/admin/users" element={<UsersAdminView {...{ authenticationStatus }} />} />
            {/* <Route path="/admin/sharetoken" element={<ShareToken {...{ authenticationStatus }} />} /> */}
            <Route path="/admin/pats" element={<PATsAdminView {...{ authenticationStatus, userRole: authenticationStatus.role }} />} />
            <Route path="/admin/sharing/consortiums" element={<ConsortiumSharingOverview {...{ authenticationStatus }} />} />
            <Route path="/admin/sharing/collaborations" element={<CollaborationSharingOverview {...{ authenticationStatus }} />} />
            <Route path="/admin/pats" element={<PATsAdminView {...{ authenticationStatus, userRole: authenticationStatus.role }} />} />
            <Route path="/admin/attributes" element={<AttributesAdminView {...{ authenticationStatus, userRole: authenticationStatus.role }} />} />
            <Route path="/admin/genotypes" element={<AdminGenotypes authenticationStatus={authenticationStatus} />} />
            <Route path="/admin/modifications" element={<AdminModifications authenticationStatus={authenticationStatus} />} />
            <Route path="/admin/proteomes" element={<AdminProteomes />} />
            {/* <Route path="/admin/sets" element={<AdminFilterSets />} /> */}
            <Route path="/admin/researchgroup" element={<AdminResearchGroup authenticationStatus={authenticationStatus} />} />
            <Route path="/admin/consortiums" element={<AdminConsortium userRole={authenticationStatus.role} />} />
            <Route path="/admin/phenotypes" element={<AdminPhenotypeAssociations />} />
            <Route path="/admin/symptoms" element={<AdminSymptoms userRole={authenticationStatus.role} />} />
            <Route path="/admin/spareparts" element={<AdminSparepart userRole={authenticationStatus.role} />} />
            <Route path="/admin/procedure" element={<AdminProcedure userRole={authenticationStatus.role} />} />
            <Route path="/admin/externalservice" element={<AdminExternalService userRole={authenticationStatus.role} />} />
            <Route path="/admin/annotations" element={<AdminAnnotations userRole={authenticationStatus.role} />} />
            <Route path="/admin/news" element={<NewsManagement {...{ authenticationStatus }} />} />
            <Route path="/admin/protocols" element={<AdminProtocols authenticationStatus={authenticationStatus} />} />
             <Route path="/admin/externalresources" element={<AdminExternalResources />} />
             <Route path="/admin/terms-of-use" element={<PolicyManagement policyType={TERMS_OF_USE} />} />,
             <Route path="/admin/data-protection" element={<PolicyManagement policyType={DATA_PROTECTION} />} />,
             <Route path="/admin/impressum" element={<ImpressumManagement />} />,
              <Route path="/admin/plates" element={<PlatesAdmin userRole={authenticationStatus.role} />} />
              <Route path="/admin/modular-procedures" element={<ModularProceduresAdmin userRole={authenticationStatus.role} />} />
              <Route path="/admin/reports" element={<AdminReports {...{ authenticationStatus }} />} />
              <Route path="/admin/states" element={<StatesAdmin userRole={authenticationStatus.role} />} />
              <Route path="/admin/notifications" element={<NotificationsAdmin userRole={authenticationStatus.role} />} />
          </Route>

          <Route
            path="/admin/users/:tag"
            element={
              <ProtectedRoute isAuthenticated={authenticationStatus.isAuth} isLoadingToken={tokenValidIsFetching || tokenValidIsLoading}>
                <UserView {...{ authenticationStatus }} />
              </ProtectedRoute>
            }
          />

          
          <Route
            path="/admin/attributes/:tag"
            element={
                <ProtectedRoute
                    isAuthenticated={authenticationStatus.isAuth}
                    isLoadingToken={tokenValidIsFetching || tokenValidIsLoading}
                >
                    <AttributeDetailView userRole={authenticationStatus.role} />
                </ProtectedRoute>
            }
        />
          

          <Route
            path="/impressum"
            element={
              <Impressum />
            }
          />
          <Route
              path="/contact"
              element={
                  <div>
                      <h3>Contact</h3>
                      <p>
                          Please utilize the discussion and issue sections of the{" "}
                          <a href="https://github.com/hnolcol/mitocube" target="_blank" rel="noreferrer">
                              <span className="h1-span">github</span>
                          </a>{" "}
                          repository for requesting new web application features.
                      </p>
                      <p>
                          For any other inquiries, please fill out the form below. Our support team will respond to your message as soon as possible.
                      </p>  
                      <ContactTicketForm />
                  </div>
              }
          />
        </Routes>
        </PolicyGate>
        <PendingConsortiumShareRequestDialog />
        <PendingCollaborationRequestDialog userRole={authenticationStatus.role} />
      </div>
    </div>
  );
}

export default App;
