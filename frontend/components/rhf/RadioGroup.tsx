"use client";

import FormControl from "@mui/material/FormControl";
import FormControlLabel from "@mui/material/FormControlLabel";
import FormHelperText from "@mui/material/FormHelperText";
import Radio from "@mui/material/Radio";
import RadioGroup from "@mui/material/RadioGroup";
import {
  Controller,
  type FieldErrors,
  type FieldPath,
  type FieldValues,
  type UseControllerProps,
} from "react-hook-form";
import { getFieldErrorMessage } from "./field-error";

type Opcao = {
  value: string;
  label: string;
};

type InputProps<
  TFieldValues extends FieldValues,
  TName extends FieldPath<TFieldValues>,
> = UseControllerProps<TFieldValues, TName> & {
  errors: FieldErrors<TFieldValues>;
  options: readonly Opcao[];
  labelId?: string;
  helperText?: React.ReactNode;
};

/**
 * Grupo de rádio do Material UI ligado ao `control` do React Hook Form.
 * `errors` vem de `formState.errors` e marca o grupo quando a validação falha.
 */
const RHFRadioGroup = <
  TFieldValues extends FieldValues,
  TName extends FieldPath<TFieldValues>,
>({
  control,
  name,
  errors,
  options,
  defaultValue,
  rules,
  shouldUnregister,
  disabled,
  labelId,
  helperText,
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
        <FormControl
          disabled={field.disabled || disabled}
          error={Boolean(message)}
        >
          <RadioGroup
            aria-labelledby={labelId}
            name={field.name}
            value={field.value ?? ""}
            onBlur={field.onBlur}
            onChange={(event) => field.onChange(event.target.value)}
            sx={{ gap: 2 }}
          >
            {options.map((opcao, indice) => (
              <FormControlLabel
                key={opcao.value}
                value={opcao.value}
                control={
                  <Radio
                    slotProps={{
                      input: {
                        ref: indice === 0 ? field.ref : undefined,
                      },
                    }}
                  />
                }
                label={opcao.label}
                sx={{ mx: 0, gap: 0 }}
              />
            ))}
          </RadioGroup>
          {message || helperText ? (
            <FormHelperText>{message ?? helperText}</FormHelperText>
          ) : null}
        </FormControl>
      )}
    />
  );
};

export default RHFRadioGroup;
