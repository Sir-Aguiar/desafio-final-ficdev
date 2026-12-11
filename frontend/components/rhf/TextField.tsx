"use client";

import TextField, { type TextFieldProps } from "@mui/material/TextField";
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
  Omit<TextFieldProps, "name" | "defaultValue"> & {
    errors: FieldErrors<TFieldValues>;
  };

/**
 * Campo de texto do Material UI ligado ao `control` do React Hook Form.
 * `errors` vem de `formState.errors` e marca o campo quando a validação falha.
 */
const RHFTextField = <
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
  onChange,
  helperText,
  id,
  ...textFieldProps
}: InputProps<TFieldValues, TName>) => {
  const message = getFieldErrorMessage(errors, name);

  return (
    <Controller
      control={control}
      name={name}
      defaultValue={defaultValue}
      rules={rules}
      shouldUnregister={shouldUnregister}
      disabled={disabled}
      render={({ field }) => (
        <TextField
          fullWidth
          variant="outlined"
          {...textFieldProps}
          id={id ?? name}
          name={field.name}
          inputRef={field.ref}
          value={field.value ?? ""}
          onBlur={field.onBlur}
          disabled={field.disabled || disabled}
          label={label}
          error={Boolean(message)}
          helperText={message ?? helperText}
          onChange={(event) => {
            field.onChange(event);
            onChange?.(event);
          }}
        />
      )}
    />
  );
};

export default RHFTextField;
