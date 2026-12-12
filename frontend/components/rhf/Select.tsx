"use client";

import FormControl from "@mui/material/FormControl";
import FormHelperText from "@mui/material/FormHelperText";
import InputLabel from "@mui/material/InputLabel";
import Select, { type SelectProps } from "@mui/material/Select";
import {
  Controller,
  type FieldErrors,
  type FieldPath,
  type FieldValues,
  type UseControllerProps,
} from "react-hook-form";
import { getFieldErrorMessage } from "./field-error";

type InputProps<
  TFieldValues extends FieldValues,
  TName extends FieldPath<TFieldValues>,
> = UseControllerProps<TFieldValues, TName> &
  Omit<SelectProps, "name" | "defaultValue"> & {
    errors: FieldErrors<TFieldValues>;
    label: string;
    formControlProps?: Omit<React.ComponentProps<typeof FormControl>, "error">;
    helperText?: React.ReactNode;
  };

/**
 * Select do Material UI ligado ao `control` do React Hook Form.
 * `errors` vem de `formState.errors` e marca o campo quando a validação falha.
 */
const RHFSelect = <
  TFieldValues extends FieldValues,
  TName extends FieldPath<TFieldValues>,
>({
  control,
  name,
  label,
  errors,
  defaultValue,
  rules,
  shouldUnregister,
  disabled,
  formControlProps,
  children,
  onChange,
  helperText,
  ...props
}: InputProps<TFieldValues, TName>) => {
  const message = getFieldErrorMessage(errors, name);
  const labelId = `${name}-label`;

  return (
    <Controller
      control={control}
      name={name}
      defaultValue={defaultValue}
      rules={rules}
      shouldUnregister={shouldUnregister}
      disabled={disabled}
      render={({ field }) => (
        <FormControl
          fullWidth
          {...formControlProps}
          disabled={field.disabled || formControlProps?.disabled}
          error={Boolean(message)}
        >
          <InputLabel id={labelId}>{label}</InputLabel>
          <Select
            label={label}
            labelId={labelId}
            {...props}
            name={field.name}
            inputRef={field.ref}
            value={field.value ?? ""}
            onBlur={field.onBlur}
            disabled={field.disabled || disabled}
            onChange={(event, child) => {
              field.onChange(event);
              onChange?.(event, child);
            }}
          >
            {children}
          </Select>
          {message || helperText ? (
            <FormHelperText>{message ?? helperText}</FormHelperText>
          ) : null}
        </FormControl>
      )}
    />
  );
};

export default RHFSelect;
