import { useEffect, useMemo, useRef, useState } from "react";

/*
 * City picker. Click it empty and you see the popular (main) cities. Type and the best matches come first:
 * names that start with the text, then main cities before stops. Lists from /origins and /destinations carry
 * a `main` flag. The "all stations" list does not.
 */
export function Picker({ label, options, value, nameHint, onChange, disabled, hint, icon }) {
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const selected = options.find((o) => o.id === value);
  const shownName = selected ? selected.name : value ? nameHint || "" : "";
  const hasFlags = options.some((o) => o.main);
  const editing = useRef(false);

  // Keep the box in step with the chosen place. Skip it when the change came from the user typing.
  useEffect(() => {
    if (editing.current) {
      editing.current = false;
      return;
    }
    setText(shownName);
  }, [value, shownName]);

  const q = text.trim().toLowerCase();
  const typing = q !== "" && q !== shownName.toLowerCase();

  const list = useMemo(() => {
    if (!typing) return hasFlags ? options.filter((o) => o.main).slice(0, 12) : [];
    const rank = (o) => [o.name.toLowerCase().startsWith(q) ? 0 : 1, o.main ? 0 : 1];
    return options
      .filter((o) => o.name.toLowerCase().includes(q))
      .sort((a, b) => {
        const [x, y] = [rank(a), rank(b)];
        return x[0] - y[0] || x[1] - y[1] || a.name.localeCompare(b.name);
      })
      .slice(0, 20);
  }, [options, q, typing, hasFlags]);

  const pick = (o) => {
    onChange(o.id, o);
    setText(o.name);
    setOpen(false);
  };
  const onKey = (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((i) => Math.min(i + 1, list.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter" && open && list[active]) {
      e.preventDefault();
      pick(list[active]);
    } else if (e.key === "Escape") setOpen(false);
  };

  return (
    <label className="picker">
      <span className="picon" aria-hidden="true">{icon}</span>
      <span className="pbody">
        <span className="plabel">{label}</span>
        <input
          value={text}
          disabled={disabled}
          placeholder={hint}
          autoComplete="off"
          onFocus={(e) => {
            setOpen(true);
            setActive(0);
            e.target.select();
          }}
          onBlur={() => {
            setOpen(false);
            setText(shownName);
          }}
          onKeyDown={onKey}
          onChange={(e) => {
            setText(e.target.value);
            setOpen(true);
            setActive(0);
            if (value) {
              editing.current = true;
              onChange("", null);
            }
          }}
        />
      </span>
      {open && !disabled && (
        <div className="menu" role="listbox">
          {list.length === 0 && <div className="grp">{typing ? "No match" : hasFlags ? "No places" : "Type to search"}</div>}
          {list.length > 0 && <div className="grp">{!typing ? "Popular cities" : hasFlags ? "Best matches" : "Stations"}</div>}
          {list.map((o, i) => (
            <div
              key={o.id}
              role="option"
              aria-selected={i === active}
              className={`opt${i === active ? " active" : ""}`}
              onMouseDown={(e) => {
                e.preventDefault();
                pick(o);
              }}
              onMouseEnter={() => setActive(i)}
            >
              <span>{o.name}</span>
              <small className="muted">
                {hasFlags && !o.main ? "stop · " : ""}
                {o.state}
              </small>
            </div>
          ))}
        </div>
      )}
    </label>
  );
}
