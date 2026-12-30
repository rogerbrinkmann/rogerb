import { useEffect, useState } from "react";
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from "firebase/auth";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
} from "firebase/firestore";
import { auth, db, initializeFirebaseAnalytics, ownerUid } from "./firebase.js";
import { getFirebaseAuthErrorMessage } from "./authMessages.js";
import { formatEventDates, upcomingEvents } from "./events.js";
import {
  LINK_TITLE_LIMIT,
  LINK_URL_LIMIT,
  validateLinkInput,
} from "./links.js";

const GOOGLE_PROVIDER = new GoogleAuthProvider();
const EMPTY_LINK = { title: "", url: "" };

export default function App() {
  const [user, setUser] = useState(null);
  const [isAuthLoading, setIsAuthLoading] = useState(Boolean(auth));
  const [isBusy, setIsBusy] = useState(false);
  const [authError, setAuthError] = useState("");
  const [links, setLinks] = useState([]);
  const [linksError, setLinksError] = useState("");
  const [events, setEvents] = useState(null);
  const [eventsError, setEventsError] = useState("");
  const [form, setForm] = useState(EMPTY_LINK);
  const [editingLinkId, setEditingLinkId] = useState(null);
  const [formError, setFormError] = useState("");
  const [formStatus, setFormStatus] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [deletingLinkId, setDeletingLinkId] = useState(null);

  const isOwner = Boolean(user && ownerUid && user.uid === ownerUid);

  useEffect(() => {
    void initializeFirebaseAnalytics();
  }, []);

  useEffect(() => {
    if (!auth) {
      setIsAuthLoading(false);
      return undefined;
    }

    return onAuthStateChanged(
      auth,
      (nextUser) => {
        setUser(nextUser);
        setIsAuthLoading(false);
        setAuthError("");
      },
      (error) => {
        setAuthError(getFirebaseAuthErrorMessage(error));
        setIsAuthLoading(false);
      },
    );
  }, []);

  useEffect(() => {
    if (!db) {
      setLinks([]);
      return undefined;
    }

    const linksQuery = query(
      collection(db, "links"),
      orderBy("createdAt", "desc"),
    );

    return onSnapshot(
      linksQuery,
      (snapshot) => {
        setLinks(
          snapshot.docs.map((linkDocument) => ({
            id: linkDocument.id,
            ...linkDocument.data(),
          })),
        );
        setLinksError("");
      },
      (error) => {
        setLinksError(getFirestoreErrorMessage(error));
      },
    );
  }, []);

  useEffect(() => {
    setEvents(null);
    setEventsError("");

    if (!db || !isOwner) {
      return undefined;
    }

    return onSnapshot(
      collection(db, "eventDrafts"),
      (snapshot) => {
        setEvents(
          snapshot.docs.map((eventDocument) => ({
            id: eventDocument.id,
            ...eventDocument.data(),
          })),
        );
        setEventsError("");
      },
      (error) => {
        setEventsError(getFirestoreErrorMessage(error));
      },
    );
  }, [isOwner]);

  useEffect(() => {
    setForm(EMPTY_LINK);
    setEditingLinkId(null);
    setFormError("");
    setFormStatus("");
  }, [user?.uid]);

  useEffect(() => {
    if (editingLinkId) {
      document.getElementById("link-title")?.focus();
    }
  }, [editingLinkId]);

  async function handleAuthAction() {
    setAuthError("");

    if (!auth) {
      setAuthError("Firebase is not configured. Add the web app settings to .env.local.");
      return;
    }

    setIsBusy(true);

    try {
      if (user) {
        await signOut(auth);
      } else {
        await signInWithPopup(auth, GOOGLE_PROVIDER);
      }
    } catch (error) {
      setAuthError(getFirebaseAuthErrorMessage(error));
    } finally {
      setIsBusy(false);
    }
  }

  function handleFormChange(event) {
    const { name, value } = event.currentTarget;
    setForm((currentForm) => ({ ...currentForm, [name]: value }));
    setFormError("");
    setFormStatus("");
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const validation = validateLinkInput(form.title, form.url);

    if (!validation.valid) {
      setFormError(validation.message);
      setFormStatus("");
      return;
    }

    if (!isOwner || !db) {
      setFormError("Sign in with the configured owner account to manage links.");
      return;
    }

    const wasEditing = Boolean(editingLinkId);
    setIsSaving(true);
    setFormError("");
    setFormStatus("");

    try {
      if (wasEditing) {
        await updateDoc(doc(db, "links", editingLinkId), {
          ...validation.value,
          updatedAt: serverTimestamp(),
        });
      } else {
        await addDoc(collection(db, "links"), {
          ...validation.value,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      setForm(EMPTY_LINK);
      setEditingLinkId(null);
      setFormStatus(wasEditing ? "Link updated." : "Link added.");
    } catch (error) {
      setFormError(getFirestoreErrorMessage(error));
    } finally {
      setIsSaving(false);
    }
  }

  function startEditing(link) {
    setForm({ title: link.title, url: link.url });
    setEditingLinkId(link.id);
    setFormError("");
    setFormStatus("");
    document.getElementById("link-manager")?.scrollIntoView({ behavior: "smooth" });
  }

  function cancelEditing() {
    setForm(EMPTY_LINK);
    setEditingLinkId(null);
    setFormError("");
    setFormStatus("");
  }

  async function handleDelete(link) {
    if (!db || !isOwner) {
      return;
    }

    if (!window.confirm(`Delete "${link.title}"?`)) {
      return;
    }

    setDeletingLinkId(link.id);
    setLinksError("");
    setFormStatus("");

    try {
      await deleteDoc(doc(db, "links", link.id));
      if (editingLinkId === link.id) {
        cancelEditing();
      }
      setFormStatus("Link deleted.");
    } catch (error) {
      setLinksError(getFirestoreErrorMessage(error));
    } finally {
      setDeletingLinkId(null);
    }
  }

  return (
    <main className="landing-page">
      <header className="site-header">
        <h1 className="site-name">rogerb.de</h1>
        <div className="header-actions">
          <button
            className="auth-button"
            type="button"
            onClick={handleAuthAction}
            disabled={isAuthLoading || isBusy}
          >
            {user ? "Sign out" : "Sign in with Google"}
          </button>
          {authError && (
            <p className="auth-error" role="alert">
              {authError}
            </p>
          )}
        </div>
      </header>

      {linksError && (
        <p className="data-error" role="alert">
          {linksError}
        </p>
      )}

      {user && !isOwner && (
        <div className="page-notices">
          {user && !ownerUid && (
            <p className="owner-setup" role="status">
              To manage links, set <code>VITE_SITE_OWNER_UID</code> and replace
              the owner UID placeholder in <code>firestore.rules</code> with
              your Firebase Authentication UID.
            </p>
          )}
          {user && ownerUid && !isOwner && (
            <p className="owner-setup" role="status">
              This Google account can view links but is not configured to
              manage them.
            </p>
          )}
        </div>
      )}

      <div className={`content-grid${isOwner ? " content-grid--owner" : ""}`}>
        <div className="primary-column">
          {links.length > 0 && (
            <section className="links-section" aria-labelledby="links-heading">
              <h2 className="section-heading" id="links-heading">Links</h2>
              <ul className="links-list">
                {links.map((link) => (
                  <li className="link-item" key={link.id}>
                    <a className="website-link" href={link.url} target="_blank" rel="noopener noreferrer">
                      {link.title}
                    </a>
                    {isOwner && (
                      <div className="link-actions">
                        <button
                          className="text-button"
                          type="button"
                          onClick={() => startEditing(link)}
                        >
                          Edit
                        </button>
                        <button
                          className="text-button delete-button"
                          type="button"
                          onClick={() => handleDelete(link)}
                          disabled={deletingLinkId === link.id}
                        >
                          {deletingLinkId === link.id ? "Deleting..." : "Delete"}
                        </button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {isOwner && (
            <section className="link-manager" id="link-manager">
              <h2>Manage links</h2>
              <form className="link-form" onSubmit={handleSubmit}>
                <label htmlFor="link-title">Name</label>
                <input
                  autoComplete="off"
                  id="link-title"
                  maxLength={LINK_TITLE_LIMIT}
                  name="title"
                  onChange={handleFormChange}
                  placeholder="Link name"
                  required
                  value={form.title}
                />

                <label htmlFor="link-url">Website URL</label>
                <input
                  autoComplete="url"
                  id="link-url"
                  maxLength={LINK_URL_LIMIT}
                  name="url"
                  onChange={handleFormChange}
                  placeholder="https://example.com"
                  required
                  type="url"
                  value={form.url}
                />

                {formError && (
                  <p className="auth-error" role="alert">
                    {formError}
                  </p>
                )}
                {formStatus && (
                  <p className="form-status" role="status">
                    {formStatus}
                  </p>
                )}

                <div className="form-actions">
                  <button className="auth-button form-button" type="submit" disabled={isSaving}>
                    {isSaving
                      ? "Saving..."
                      : editingLinkId
                        ? "Update link"
                        : "Add link"}
                  </button>
                  {editingLinkId && (
                    <button
                      className="text-button"
                      type="button"
                      onClick={cancelEditing}
                      disabled={isSaving}
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </form>
            </section>
          )}
        </div>

        {isOwner && (
          <section className="events-panel">
            <h2>Upcoming events (unreviewed)</h2>
            {eventsError ? (
              <p className="data-error" role="alert">
                {eventsError}
              </p>
            ) : events === null ? (
              <p className="event-details" role="status">Loading events...</p>
            ) : (
              <EventList events={upcomingEvents(events)} />
            )}
          </section>
        )}
      </div>
    </main>
  );
}

function EventList({ events }) {
  if (events.length === 0) {
    return <p className="event-details">No upcoming events.</p>;
  }

  return (
    <ul className="events-list">
      {events.map((event) => (
        <li className="event-item" key={event.id}>
          <h3>{event.title}</h3>
          <p className="event-details">
            {[formatEventDates(event), event.location].filter(Boolean).join(" · ")}
          </p>
          {event.description && <p className="event-details">{event.description}</p>}
          {/^https?:\/\//i.test(event.registrationUrl ?? "") && (
            <a
              className="website-link"
              href={event.registrationUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              Registration
            </a>
          )}
        </li>
      ))}
    </ul>
  );
}

function getFirestoreErrorMessage(error) {
  const code = typeof error?.code === "string" ? error.code : "";

  if (code === "permission-denied") {
    return "Firestore blocked this request. Check the owner UID in VITE_SITE_OWNER_UID and firestore.rules, then deploy the rules.";
  }

  if (code === "unavailable") {
    return "Firestore is unavailable. Check your connection and try again.";
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  return "Could not load or save data. Please try again.";
}
