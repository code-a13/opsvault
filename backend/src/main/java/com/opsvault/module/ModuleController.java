package com.opsvault.module;

import com.opsvault.module.ModuleDto.ModuleRequest;
import com.opsvault.module.ModuleDto.ModuleResponse;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/modules")
public class ModuleController {

    private final ModuleService moduleService;

    public ModuleController(ModuleService moduleService) {
        this.moduleService = moduleService;
    }

    @GetMapping
    public List<ModuleResponse> listAll() {
        return moduleService.listAll();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ModuleResponse create(@Valid @RequestBody ModuleRequest req) {
        return moduleService.create(req);
    }

    @PutMapping("/{id}")
    public ModuleResponse update(@PathVariable Long id, @Valid @RequestBody ModuleRequest req) {
        return moduleService.update(id, req);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id) {
        moduleService.delete(id);
    }
}