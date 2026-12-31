"use client";

import { useState, type KeyboardEvent } from "react";
import { AppIcon } from "../app-icons";
import styles from "./admin.module.css";

const sameText = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
/** Short words as tags. Suggestions found elsewhere wait below as buttons. */
export function Tags({ id, help, one, value, found = [], same = sameText, onChange }: { id: string; help?: string; /** What one tag is: "skill". */ one: string; value: string[]; found?: string[]; same?: (a: string, b: string) => boolean; onChange: (tags: string[]) => void }) {
  const [text, setText] = useState("");
  const add = (raw: string) => {
    const next = [...value];
    for (const tag of raw.split(/[,;\n]/).map(part => part.trim().replace(/\s+/g, " ")).filter(Boolean)) if (!next.some(item => sameText(item, tag))) next.push(tag.slice(0, 60));
    onChange(next); setText("");
  };
  const key = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter" && !event.nativeEvent.isComposing) { event.preventDefault(); if (text.trim()) add(text); }
    else if (event.key === "Backspace" && !text && value.length) { event.preventDefault(); onChange(value.slice(0, -1)); }
  };
  const left = found.filter(tag => !value.some(item => same(item, tag)));
  return <>
    <div className={styles.tags}>
      {value.map(tag => <span key={tag}>{tag}<button type="button" aria-label={`Remove ${tag}`} onClick={() => onChange(value.filter(item => item !== tag))}><AppIcon name="close" size={13} /></button></span>)}
      <input id={id} value={text} autoComplete="off" maxLength={300} placeholder={value.length ? "Add another" : `Type a ${one}, then Enter`} aria-describedby={help} onChange={event => /[,;]/.test(event.target.value) ? add(event.target.value) : setText(event.target.value)} onKeyDown={key} onBlur={() => text.trim() && add(text)} />
    </div>
    {left.length > 0 && <div className={styles.found}><span>Found in the description:</span>{left.slice(0, 12).map(tag => <button key={tag} type="button" onClick={() => add(tag)}><AppIcon name="plus" size={14} />{tag}</button>)}{left.length > 1 && <button type="button" onClick={() => add(left.join(","))}>Add all</button>}</div>}
  </>;
}
