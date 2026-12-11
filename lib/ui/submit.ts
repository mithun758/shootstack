import * as React from "react";

/**
 * Submit a form through a server action without React 19 resetting the fields afterwards.
 * A `<form action>` clears uncontrolled inputs when the action finishes, so a validation error
 * would wipe everything the person typed. Dispatching inside a transition keeps their input.
 */
export function submitWith(action: (formData: FormData) => void) {
  return (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    React.startTransition(() => action(data));
  };
}
