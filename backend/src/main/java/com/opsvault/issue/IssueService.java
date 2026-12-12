package com.opsvault.issue;

import com.opsvault.common.ResourceNotFoundException;
import com.opsvault.issue.IssueDto.*;
import com.opsvault.module.ModuleEntity;
import com.opsvault.module.ModuleService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.List;

@Service
public class IssueService {

    private final IssueRepository issueRepository;
    private final QueryRepository queryRepository;
    private final NoteRepository noteRepository;
    private final ModuleService moduleService;

    public IssueService(IssueRepository issueRepository,
                        QueryRepository queryRepository,
                        NoteRepository noteRepository,
                        ModuleService moduleService) {
        this.issueRepository = issueRepository;
        this.queryRepository = queryRepository;
        this.noteRepository = noteRepository;
        this.moduleService = moduleService;
    }

    @Transactional(readOnly = true)
    public List<IssueSummary> listByModule(Long moduleId) {
        moduleService.getEntityOrThrow(moduleId);
        return issueRepository.findByModuleIdOrderByIssueDateDescIdDesc(moduleId)
                .stream().map(this::toSummary).toList();
    }

    @Transactional(readOnly = true)
    public IssueDetail getDetail(Long issueId) {
        IssueEntity issue = getIssueOrThrow(issueId);
        List<QueryResponse> queries = queryRepository.findByIssueIdOrderByDisplayOrderAscIdAsc(issueId)
                .stream().map(this::toQueryResponse).toList();
        List<NoteResponse> notes = noteRepository.findByIssueIdOrderByCreatedAtAscIdAsc(issueId)
                .stream().map(this::toNoteResponse).toList();
        return new IssueDetail(
                issue.getId(), issue.getModule().getId(), issue.getAccountName(),
                issue.getIssueName(), issue.getIssueDate(), issue.getCreatedAt(),
                issue.getUpdatedAt(), queries, notes
        );
    }

    @Transactional
    public IssueSummary createIssue(IssueRequest req) {
        ModuleEntity module = moduleService.getEntityOrThrow(req.moduleId());
        IssueEntity entity = new IssueEntity();
        entity.setModule(module);
        entity.setAccountName(req.accountName().trim());
        entity.setIssueName(req.issueName().trim());
        entity.setIssueDate(req.issueDate() != null ? req.issueDate() : LocalDate.now());
        return toSummary(issueRepository.save(entity));
    }

    @Transactional
    public IssueSummary updateIssue(Long id, IssueRequest req) {
        IssueEntity entity = getIssueOrThrow(id);
        ModuleEntity module = moduleService.getEntityOrThrow(req.moduleId());
        entity.setModule(module);
        entity.setAccountName(req.accountName().trim());
        entity.setIssueName(req.issueName().trim());
        if (req.issueDate() != null) {
            entity.setIssueDate(req.issueDate());
        }
        return toSummary(issueRepository.save(entity));
    }

    @Transactional
    public void deleteIssue(Long id) {
        IssueEntity entity = getIssueOrThrow(id);
        issueRepository.delete(entity);
    }

    // --- Queries (issue-attached or standalone module-level) ---

    @Transactional(readOnly = true)
    public List<QueryResponse> listQueriesByModule(Long moduleId) {
        moduleService.getEntityOrThrow(moduleId);
        return queryRepository.findByModuleIdOrderByUpdatedAtDescIdDesc(moduleId)
                .stream().map(this::toQueryResponse).toList();
    }

    @Transactional
    public QueryResponse createQuery(QueryRequest req) {
        ModuleEntity module = moduleService.getEntityOrThrow(req.moduleId());
        IssueEntity issue = null;
        if (req.issueId() != null) {
            issue = getIssueOrThrow(req.issueId());
            module = issue.getModule();
        }
        QueryEntity q = new QueryEntity();
        q.setModule(module);
        q.setIssue(issue);
        q.setTitle(req.title().trim());
        q.setSqlText(req.sqlText());
        q.setDisplayOrder(req.displayOrder() != null ? req.displayOrder() : 0);
        return toQueryResponse(queryRepository.save(q));
    }

    @Transactional
    public QueryResponse updateQuery(Long id, QueryRequest req) {
        QueryEntity q = queryRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Query not found: " + id));
        q.setTitle(req.title().trim());
        q.setSqlText(req.sqlText());
        if (req.displayOrder() != null) {
            q.setDisplayOrder(req.displayOrder());
        }
        return toQueryResponse(queryRepository.save(q));
    }

    @Transactional
    public void deleteQuery(Long id) {
        if (!queryRepository.existsById(id)) {
            throw new ResourceNotFoundException("Query not found: " + id);
        }
        queryRepository.deleteById(id);
    }

    // --- Notes ---

    @Transactional
    public NoteResponse createNote(NoteRequest req) {
        ModuleEntity module = moduleService.getEntityOrThrow(req.moduleId());
        IssueEntity issue = null;
        if (req.issueId() != null) {
            issue = getIssueOrThrow(req.issueId());
            module = issue.getModule();
        }
        NoteEntity n = new NoteEntity();
        n.setModule(module);
        n.setIssue(issue);
        n.setContent(req.content().trim());
        return toNoteResponse(noteRepository.save(n));
    }

    @Transactional
    public NoteResponse updateNote(Long id, NoteRequest req) {
        NoteEntity n = noteRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Note not found: " + id));
        n.setContent(req.content().trim());
        return toNoteResponse(noteRepository.save(n));
    }

    @Transactional
    public void deleteNote(Long id) {
        if (!noteRepository.existsById(id)) {
            throw new ResourceNotFoundException("Note not found: " + id);
        }
        noteRepository.deleteById(id);
    }

    private IssueEntity getIssueOrThrow(Long id) {
        return issueRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Issue not found: " + id));
    }

    private IssueSummary toSummary(IssueEntity e) {
        return new IssueSummary(e.getId(), e.getModule().getId(), e.getAccountName(),
                e.getIssueName(), e.getIssueDate(), e.getCreatedAt(), e.getUpdatedAt());
    }

    private QueryResponse toQueryResponse(QueryEntity q) {
        return new QueryResponse(q.getId(), q.getModule().getId(),
                q.getIssue() != null ? q.getIssue().getId() : null,
                q.getTitle(), q.getSqlText(), q.getDisplayOrder(), q.getUpdatedAt());
    }

    private NoteResponse toNoteResponse(NoteEntity n) {
        return new NoteResponse(n.getId(), n.getModule().getId(),
                n.getIssue() != null ? n.getIssue().getId() : null,
                n.getContent(), n.getCreatedAt(), n.getUpdatedAt());
    }
}