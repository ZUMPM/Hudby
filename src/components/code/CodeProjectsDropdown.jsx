import { useState, useEffect, useRef, useMemo, useId } from "react";
import { getProjectMode, getProjectStatus } from "@/lib/codeProjectWorkspace";
import { motion, AnimatePresence } from "framer-motion";
import { Search, ChevronDown, Folder, Plus, Rocket, Loader2, AlertCircle, Github, MoreHorizontal, Pencil, Trash2, Check, X } from "lucide-react";

// Shared project switcher for the separate App Builder and Code workspaces.
export default function CodeProjectsDropdown({ projects, activeProject, onSelect, onNew, loading, mode = "builder", onRename, onDelete }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [menuId, setMenuId] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [editTitle, setEditTitle] = useState("");
  const [deleteConfirmId, setDeleteConfirmId] = useState(null);
  const [workingId, setWorkingId] = useState(null);
  const [actionError, setActionError] = useState("");
  const ref = useRef(null);
  const buttonRef = useRef(null);
  const editRef = useRef(null);
  const panelId = useId();

  useEffect(() => {
    const pointerHandler = (event) => {
      if (ref.current && !ref.current.contains(event.target)) {
        setOpen(false);
        setMenuId(null);
        setDeleteConfirmId(null);
      }
    };
    const keyHandler = (event) => {
      if (event.key === "Escape" && open) {
        setOpen(false);
        setMenuId(null);
        setDeleteConfirmId(null);
        buttonRef.c¶»§q«^