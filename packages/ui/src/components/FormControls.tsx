import type {
	InputHTMLAttributes,
	ReactNode,
	SelectHTMLAttributes,
	TextareaHTMLAttributes,
} from "react";
import { cn } from "../lib/cn.js";

export function FieldLabel({ htmlFor, children }: { htmlFor?: string; children: ReactNode }) {
	return (
		<label
			htmlFor={htmlFor}
			className="text-[11.5px] font-medium"
			style={{ color: "var(--vf-text-secondary)" }}
		>
			{children}
		</label>
	);
}

export function TextInput({
	className,
	leadingIcon,
	...props
}: InputHTMLAttributes<HTMLInputElement> & { leadingIcon?: ReactNode }) {
	if (leadingIcon) {
		return (
			<div className={cn("relative flex items-center", className)}>
				<span
					aria-hidden="true"
					className="pointer-events-none absolute left-2.5 flex items-center"
					style={{ color: "var(--vf-text-muted)" }}
				>
					{leadingIcon}
				</span>
				<input {...props} className="vf-input w-full py-1.5 pr-2.5 pl-8 text-xs" />
			</div>
		);
	}
	return <input {...props} className={cn("vf-input px-2.5 py-1.5 text-xs", className)} />;
}

export function TextArea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
	return <textarea {...props} className={cn("vf-input px-2.5 py-2 text-xs", className)} />;
}

export function SelectInput({
	className,
	children,
	...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
	return (
		<select {...props} className={cn("vf-select px-2.5 py-1.5 text-xs", className)}>
			{children}
		</select>
	);
}
